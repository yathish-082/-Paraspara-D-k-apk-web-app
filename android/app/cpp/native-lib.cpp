#include <jni.h>
#include <cmath>

// Paraspara Diksha native study core.
// Mirrors reviewCard() in src/lib/engine/srs.ts and sm2() in
// services/java-scoring/ScoringService.java exactly.
//   ease      current ease factor (1.3 .. 3.0)
//   interval  current interval in days (0 for a brand new card)
//   reps      successful repetitions
//   rating    0 = Again, 1 = Hard, 2 = Good, 3 = Easy
// Returns {ease, intervalDays, reps} as a double[3].

extern "C" JNIEXPORT jdoubleArray JNICALL
Java_com_paraspara_diksha_NativeCore_sm2(JNIEnv *env, jclass, jdouble ease,
                                         jdouble interval, jint reps, jint rating) {
    double e = ease;
    double i = interval;
    int r = reps;
    int q = rating;

    if (q < 0) q = 0;
    if (q > 3) q = 3;

    if (q == 0) {
        r = 0;
        e = std::fmax(1.3, e - 0.2);
        i = 0.0;
    } else if (q == 1) {
        e = std::fmax(1.3, e - 0.15);
        i = (r == 0) ? 1.0 : std::fmax(1.0, i * 1.2);
        r += 1;
    } else if (q == 2) {
        if (r == 0) i = 1.0;
        else if (r == 1) i = 3.0;
        else i = std::fmax(2.0, i * e);
        r += 1;
    } else {
        e = std::fmin(3.0, e + 0.15);
        if (r == 0) i = 3.0;
        else if (r == 1) i = 6.0;
        else i = std::fmax(3.0, i * e * 1.25);
        r += 1;
    }

    i = std::round(i * 10.0) / 10.0;

    jdouble out[3] = {static_cast<jdouble>(e), static_cast<jdouble>(i), static_cast<jdouble>(r)};
    jdoubleArray arr = env->NewDoubleArray(3);
    if (arr != nullptr) {
        env->SetDoubleArrayRegion(arr, 0, 3, out);
    }
    return arr;
}

// Predicted exam score from section accuracies (0..1) and weights.
// Mirrors predictedScore()-style weighting used by the TS planner.
extern "C" JNIEXPORT jdouble JNICALL
Java_com_paraspara_diksha_NativeCore_expectedScore(JNIEnv *env, jclass,
                                                   jdoubleArray accuracies,
                                                   jdoubleArray weights,
                                                   jdouble maxMarks) {
    jsize n = env->GetArrayLength(accuracies);
    jdouble *acc = env->GetDoubleArrayElements(accuracies, nullptr);
    jdouble *w = env->GetDoubleArrayElements(weights, nullptr);
    double num = 0.0, den = 0.0;
    for (jsize k = 0; k < n; k++) {
        double weight = (w != nullptr) ? w[k] : 1.0;
        num += (acc != nullptr ? acc[k] : 0.0) * weight;
        den += weight;
    }
    if (acc != nullptr) env->ReleaseDoubleArrayElements(accuracies, acc, JNI_ABORT);
    if (w != nullptr) env->ReleaseDoubleArrayElements(weights, w, JNI_ABORT);
    double value = (den > 0.0) ? (num / den) * maxMarks : 0.0;
    if (value < 0.0) value = 0.0;
    if (value > maxMarks) value = maxMarks;
    return value;
}

extern "C" JNIEXPORT jstring JNICALL
Java_com_paraspara_diksha_NativeCore_version(JNIEnv *env, jclass) {
    return env->NewStringUTF("paraspara-core/1.0 (SM-2 + scoring)");
}
