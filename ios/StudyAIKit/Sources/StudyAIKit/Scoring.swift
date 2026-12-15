import Foundation

/// Exam marking, a port of markAttempt() in src/lib/engine/score.ts.
/// Negative marking applies to objective questions only; short answers are
/// self-checked and never penalised.

public enum QuestionKind: String, Codable, Sendable { case mcq, multi, assertion, match, numerical, short }

public struct MarkableQuestion: Codable, Sendable {
    public let id: String
    public let type: String
    public let answer: String
    public let options: [String]
    public let subject: String
    public let topic: String
    public let difficulty: String
}

public struct GivenAnswer: Codable, Sendable {
    public let chosen: String?
    public let timeMs: Int

    public init(chosen: String?, timeMs: Int = 0) {
        self.chosen = chosen
        self.timeMs = timeMs
    }
}

public struct ScoreSummary: Equatable, Sendable {
    public let score: Double
    public let maxScore: Double
    public let correct: Int
    public let wrong: Int
    public let skipped: Int
    public let negative: Double
    public let attempted: Int
    public let accuracy: Double
}

public enum Scoring {
    private static func norm(_ s: String) -> String { s.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }

    public static func isCorrect(_ q: MarkableQuestion, chosen: String?) -> Bool {
        guard let chosen, !chosen.isEmpty else { return false }
        return norm(chosen) == norm(q.answer)
    }

    public static func mark(questions: [MarkableQuestion], answers: [String: GivenAnswer], negative: Double) -> ScoreSummary {
        var correct = 0, wrong = 0, skipped = 0
        var raw = 0.0
        var negativeTotal = 0.0
        for q in questions {
            let chosen = answers[q.id]?.chosen
            if chosen == nil || chosen == "" { skipped += 1; continue }
            if isCorrect(q, chosen: chosen) {
                correct += 1
                raw += 1
            } else {
                wrong += 1
                if q.type != "short" {
                    raw -= negative
                    negativeTotal += negative
                }
            }
        }
        let attempted = correct + wrong
        return ScoreSummary(
            score: (raw * 100).rounded() / 100,
            maxScore: Double(questions.count),
            correct: correct,
            wrong: wrong,
            skipped: skipped,
            negative: (negativeTotal * 100).rounded() / 100,
            attempted: attempted,
            accuracy: attempted > 0 ? ((Double(correct) / Double(attempted)) * 10000).rounded() / 100 : 0
        )
    }
}
