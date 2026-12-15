package com.paraspara.diksha;

/**
 * Thin Java facade over the C++ study core (android/app/cpp/native-lib.cpp).
 * Every call degrades to an identical pure-Java implementation when the
 * native library is missing (for example on an unsupported ABI), so the app
 * never crashes because of the polyglot split.
 */
public final class NativeCore {

    private static final boolean LOADED;

    static {
        boolean ok;
        try {
            System.loadLibrary("paraspara_core");
            ok = true;
        } catch (Throwable t) {
            ok = false;
        }
        LOADED = ok;
    }

    private NativeCore() {
    }

    public static native double[] sm2(double ease, double interval, int reps, int rating);

    public static native double expectedScore(double[] accuracies, double[] weights, double maxMarks);

    public static native String version();

    public static boolean isNative() {
        return LOADED;
    }

    public static String safeVersion() {
        if (LOADED) {
            try {
                String v = version();
                if (v != null) return v;
            } catch (Throwable ignored) {
            }
        }
        return "java-fallback (SM-2 + scoring)";
    }

    /**
     * Returns {ease, intervalDays, reps}. Identical rules to
     * src/lib/engine/srs.ts (rating: 0 Again, 1 Hard, 2 Good, 3 Easy).
     */
    public static double[] safeSm2(double ease, double interval, int reps, int rating) {
        if (LOADED) {
            try {
                double[] out = sm2(ease, interval, reps, rating);
                if (out != null && out.length == 3) return out;
            } catch (Throwable ignored) {
            }
        }
        double e = ease;
        double i = interval;
        int r = reps;
        int q = Math.max(0, Math.min(3, rating));
        if (q == 0) {
            r = 0;
            e = Math.max(1.3, e - 0.2);
            i = 0;
        } else if (q == 1) {
            e = Math.max(1.3, e - 0.15);
            i = (r == 0) ? 1 : Math.max(1, i * 1.2);
            r += 1;
        } else if (q == 2) {
            if (r == 0) i = 1;
            else if (r == 1) i = 3;
            else i = Math.max(2, i * e);
            r += 1;
        } else {
            e = Math.min(3.0, e + 0.15);
            if (r == 0) i = 3;
            else if (r == 1) i = 6;
            else i = Math.max(3, i * e * 1.25);
            r += 1;
        }
        i = Math.round(i * 10) / 10.0;
        return new double[]{e, i, r};
    }
}
