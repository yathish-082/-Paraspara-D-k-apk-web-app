# StudyAI Java scoring service

Dependency-free JVM microservice that mirrors the TypeScript scoring/SM-2 rules.

```powershell
# from the studyai folder (JDK 17+; JDK 21 is bundled at %USERPROFILE%\tools\jdk21)
& "$env:USERPROFILE\tools\jdk21\bin\java.exe" services\java-scoring\ScoringService.java
# listening on http://127.0.0.1:8081  (change with $env:PORT = "8090")
```

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/health` | – | `{service,status,version,runtime,endpoints}` |
| POST | `/sm2` | `{"ease":2.5,"interval":1,"reps":0,"quality":4}` | `{"ease":2.6,"interval":1,"reps":1}` |
| POST | `/score` | `{"correct":40,"wrong":10,"total":60,"marksPerQuestion":2,"negative":0.33}` | `{score,maxMarks,accuracy,attempted}` |
| POST | `/mastery` | `{"accuracy":0.7,"recency":0.8,"volume":0.5,"coverage":0.6}` | `{mastery,band}` |

The web app stays healthy without it: `/engine` (Engine health page) probes
`JAVA_ENGINE_URL` (default `http://127.0.0.1:8081`) and shows the JVM as
**healthy** once it is up; otherwise the TypeScript engines keep serving.

The same SM-2 step is also compiled into the Android APK as a C++ JNI library
(`android/app/cpp/native-lib.cpp`) and exposed to the web layer as
`window.ParasparaNative.sm2(ease, interval, reps, quality)`.
