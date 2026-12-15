import Foundation

/// Spaced repetition, a line-for-line Swift port of src/lib/engine/srs.ts.
/// Ratings match the four buttons in the web app:
///   0 = Again, 1 = Hard, 2 = Good, 3 = Easy.
/// Keeping this file byte-for-byte behavioural parity means an iPhone user and
/// an Android/web user see the same schedule for the same answers.

public enum Rating: Int, CaseIterable, Codable, Sendable {
    case again = 0, hard = 1, good = 2, easy = 3
}

public struct SRSCard: Codable, Equatable, Sendable {
    public enum State: String, Codable, Sendable { case new, learning, review, relearning }

    public var ease: Double
    public var intervalDays: Double
    public var reps: Int
    public var lapses: Int
    public var due: Date
    public var state: State

    public init(ease: Double = 2.5, intervalDays: Double = 0, reps: Int = 0, lapses: Int = 0, due: Date = Date(), state: State = .new) {
        self.ease = ease
        self.intervalDays = intervalDays
        self.reps = reps
        self.lapses = lapses
        self.due = due
        self.state = state
    }
}

public struct SRSReview: Equatable, Sendable {
    public let card: SRSCard
    public let leech: Bool
}

public enum SRS {
    public static let minEase = 1.3
    public static let maxEase = 3.0
    public static let leechThreshold = 8

    public static func review(_ input: SRSCard, rating: Rating, now: Date = Date()) -> SRSReview {
        var card = input

        switch rating {
        case .again:
            card.lapses += 1
            card.reps = 0
            card.ease = max(minEase, card.ease - 0.2)
            card.intervalDays = 0
            card.state = .relearning
        case .hard:
            card.ease = max(minEase, card.ease - 0.15)
            card.intervalDays = card.reps == 0 ? 1 : max(1, card.intervalDays * 1.2)
            card.reps += 1
            card.state = .review
        case .good:
            if card.reps == 0 { card.intervalDays = 1 }
            else if card.reps == 1 { card.intervalDays = 3 }
            else { card.intervalDays = max(2, card.intervalDays * card.ease) }
            card.reps += 1
            card.state = .review
        case .easy:
            card.ease = min(maxEase, card.ease + 0.15)
            if card.reps == 0 { card.intervalDays = 3 }
            else if card.reps == 1 { card.intervalDays = 6 }
            else { card.intervalDays = max(3, card.intervalDays * card.ease * 1.25) }
            card.reps += 1
            card.state = .review
        }

        // Same rounding as the TypeScript engine: interval to 0.1 day, ease to 0.01.
        card.intervalDays = (card.intervalDays * 10).rounded() / 10
        card.ease = (card.ease * 100).rounded() / 100

        var due = now
        if rating == .again {
            due = due.addingTimeInterval(10 * 60) // relearn in this session
        } else {
            let days = max(1, Int(card.intervalDays.rounded()))
            due = Calendar(identifier: .gregorian).date(byAdding: .day, value: days, to: now) ?? now
        }
        card.due = due

        return SRSReview(card: card, leech: card.lapses >= leechThreshold)
    }

    /// Human label for the next interval, identical to nextIntervalLabel() on the web.
    public static func nextIntervalLabel(_ card: SRSCard, rating: Rating) -> String {
        if rating == .again { return "10 min" }
        let next = review(card, rating: rating).card.intervalDays
        if next < 1 { return "1 day" }
        if next == 1 { return "1 day" }
        if next < 30 { return "\(Int(next.rounded())) days" }
        if next < 365 { return "\(Int((next / 30).rounded())) mo" }
        return String(format: "%.1f yr", next / 365)
    }

    public static func isDue(_ card: SRSCard, now: Date = Date()) -> Bool {
        card.due <= now
    }

    public static func retentionEstimate(_ card: SRSCard, now: Date = Date()) -> Double {
        guard card.intervalDays > 0 else { return 0 }
        let elapsed = now.timeIntervalSince(card.due) / 86_400 + card.intervalDays
        return exp(-elapsed / (card.intervalDays * 2.2))
    }
}
