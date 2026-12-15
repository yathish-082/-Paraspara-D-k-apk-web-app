import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * StudyAI Java scoring microservice (dependency-free, JDK 17+).
 *
 * Runs beside the Node app so scoring, rank and mastery have an independent
 * JVM implementation. The web app never depends on it: if this service is down
 * the TypeScript engines keep working and /engine shows "java: unhealthy".
 *
 *   GET  /health   service probe (polled by /api/engine/health)
 *   POST /sm2      {ease, interval, reps, quality}         -> {ease, interval, reps}
 *   POST /score    {correct, wrong, total, marksPerQuestion, negative} -> {score, maxMarks, accuracy, attempted}
 *   POST /mastery  {accuracy, recency, volume, coverage}   -> {mastery, band}
 *
 * Start:  java ScoringService.java          (single-file source launch)
 * Port:   PORT env var, default 8081
 */
public class ScoringService {

    private static final Pattern NUM = Pattern.compile("\"([a-zA-Z_]+)\"\\s*:\\s*(-?[0-9]+(?:\\.[0-9]+)?)");

    public static void main(String[] args) throws Exception {
        int port = 8081;
        String envPort = System.getenv("PORT");
        if (envPort != null && !envPort.isBlank()) {
            try { port = Integer.parseInt(envPort.trim()); } catch (NumberFormatException ignored) { }
        }
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.createContext("/health", ex -> json(ex, 200, health()));
        server.createContext("/sm2", ex -> handle(ex, body -> sm2(body)));
        server.createContext("/score", ex -> handle(ex, body -> score(body)));
        server.createContext("/mastery", ex -> handle(ex, body -> mastery(body)));
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.start();
        System.out.println("StudyAI Java scoring service listening on http://127.0.0.1:" + port);
    }

    private interface Work { String run(String body); }

    private static void handle(HttpExchange ex, Work work) throws IOException {
        if (!"POST".equalsIgnoreCase(ex.getRequestMethod())) {
            json(ex, 405, "{\"error\":\"method not allowed\"}");
            return;
        }
        String body = read(ex.getRequestBody());
        try {
            json(ex, 200, work.run(body));
        } catch (Exception e) {
            json(ex, 400, "{\"error\":\"" + e.getMessage().replace("\"", "'") + "\"}");
        }
    }

    private static String health() {
        return "{\"service\":\"study-scores-java\",\"status\":\"ok\",\"version\":\"1.0.0\","
                + "\"runtime\":\"" + System.getProperty("java.version") + "\","
                + "\"endpoints\":[\"/health\",\"/sm2\",\"/score\",\"/mastery\"]}";
    }

    /** SM-2 scheduling step. Mirrors reviewCard() in src/lib/engine/srs.ts exactly.
     *  Ratings: 0 = Again, 1 = Hard, 2 = Good, 3 = Easy. */
    static String sm2(String body) {
        double ease = num(body, "ease", 2.5);
        double interval = num(body, "interval", 0);
        int reps = (int) Math.round(num(body, "reps", 0));
        int rating = (int) Math.round(num(body, "rating", num(body, "quality", 2)));
        if (rating < 0) rating = 0;
        if (rating > 3) rating = 3;

        if (rating == 0) {
            reps = 0;
            ease = Math.max(1.3, ease - 0.2);
            interval = 0;
        } else if (rating == 1) {
            ease = Math.max(1.3, ease - 0.15);
            interval = reps == 0 ? 1 : Math.max(1, interval * 1.2);
            reps += 1;
        } else if (rating == 2) {
            if (reps == 0) interval = 1;
            else if (reps == 1) interval = 3;
            else interval = Math.max(2, interval * ease);
            reps += 1;
        } else {
            ease = Math.min(3.0, ease + 0.15);
            if (reps == 0) interval = 3;
            else if (reps == 1) interval = 6;
            else interval = Math.max(3, interval * ease * 1.25);
            reps += 1;
        }
        interval = Math.round(interval * 10) / 10.0;
        return "{\"ease\":" + round3(ease) + ",\"interval\":" + interval + ",\"reps\":" + reps + "}";
    }

    /** Exam scoring with negative marking, same rules as the TS scorer. */
    static String score(String body) {
        double correct = num(body, "correct", 0);
        double wrong = num(body, "wrong", 0);
        double total = num(body, "total", 0);
        double marks = num(body, "marksPerQuestion", 1);
        double negative = num(body, "negative", 0);
        if (total <= 0) total = correct + wrong;
        if (total <= 0) throw new IllegalArgumentException("total must be > 0");
        double raw = correct * marks - wrong * marks * negative;
        double maxMarks = total * marks;
        double attempted = correct + wrong;
        double accuracy = attempted > 0 ? (correct / attempted) * 100.0 : 0.0;
        return "{\"score\":" + round3(raw) + ",\"maxMarks\":" + round3(maxMarks)
                + ",\"accuracy\":" + round3(accuracy) + ",\"attempted\":" + (int) attempted + "}";
    }

    /** Mastery 0-100 from accuracy, recency, volume and coverage (each 0..1). */
    static String mastery(String body) {
        double accuracy = clamp01(num(body, "accuracy", 0));
        double recency = clamp01(num(body, "recency", 0));
        double volume = clamp01(num(body, "volume", 0));
        double coverage = clamp01(num(body, "coverage", 0));
        double value = 100.0 * (0.5 * accuracy + 0.2 * recency + 0.15 * volume + 0.15 * coverage);
        String band = value >= 75 ? "strong" : value >= 50 ? "developing" : "weak";
        return "{\"mastery\":" + round3(value) + ",\"band\":\"" + band + "\"}";
    }

    private static double clamp01(double v) { return Math.max(0, Math.min(1, v)); }

    private static double round3(double v) { return Math.round(v * 1000.0) / 1000.0; }

    private static double num(String body, String key, double fallback) {
        Matcher m = NUM.matcher(body == null ? "" : body);
        while (m.find()) {
            if (m.group(1).equals(key)) {
                return Double.parseDouble(m.group(2));
            }
        }
        return fallback;
    }

    private static String read(InputStream in) throws IOException {
        return new String(in.readAllBytes(), StandardCharsets.UTF_8);
    }

    private static void json(HttpExchange ex, int status, String payload) throws IOException {
        byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
        ex.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        ex.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = ex.getResponseBody()) {
            out.write(bytes);
        }
    }
}
