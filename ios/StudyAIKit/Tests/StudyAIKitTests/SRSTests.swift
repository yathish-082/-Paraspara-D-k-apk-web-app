import XCTest
@testable import StudyAIKit

final class SRSTests: XCTestCase {

    func testGoodRatingProgression() {
        var card = SRSCard()
        var out = SRS.review(card, rating: .good)
        XCTAssertEqual(out.card.intervalDays, 1)
        XCTAssertEqual(out.card.reps, 1)
        XCTAssertEqual(out.card.ease, 2.5)

        card = out.card
        out = SRS.review(card, rating: .good)
        XCTAssertEqual(out.card.intervalDays, 3)
        XCTAssertEqual(out.card.reps, 2)

        card = out.card
        out = SRS.review(card, rating: .good)
        XCTAssertEqual(out.card.intervalDays, 7.5)
        XCTAssertEqual(out.card.reps, 3)
    }

    func testEasyUsesUpdatedEase() {
        let card = SRSCard(ease: 2.5, intervalDays: 7.5, reps: 3, lapses: 0, due: Date(), state: .review)
        let out = SRS.review(card, rating: .easy)
        XCTAssertEqual(out.card.ease, 2.65, accuracy: 0.0001)
        XCTAssertEqual(out.card.intervalDays, 24.8, accuracy: 0.0001)
        XCTAssertEqual(out.card.reps, 4)
    }

    func testAgainResetsAndRelearnsInTenMinutes() {
        let now = Date(timeIntervalSince1970: 1_800_000_000)
        let card = SRSCard(ease: 2.5, intervalDays: 10, reps: 4, lapses: 0, due: now, state: .review)
        let out = SRS.review(card, rating: .again, now: now)
        XCTAssertEqual(out.card.reps, 0)
        XCTAssertEqual(out.card.intervalDays, 0)
        XCTAssertEqual(out.card.lapses, 1)
        XCTAssertEqual(out.card.state, .relearning)
        XCTAssertEqual(out.card.ease, 2.3, accuracy: 0.0001)
        XCTAssertEqual(out.card.due.timeIntervalSince(now), 600, accuracy: 0.5)
        XCTAssertFalse(out.leech)
    }

    func testEaseNeverDropsBelowMinimum() {
        var card = SRSCard(ease: 1.35, intervalDays: 3, reps: 2, lapses: 0, due: Date(), state: .review)
        for _ in 0..<10 { card = SRS.review(card, rating: .hard).card }
        XCTAssertEqual(card.ease, 1.3, accuracy: 0.0001)
        XCTAssertGreaterThanOrEqual(card.intervalDays, 1)
    }

    func testLeechAfterEightLapses() {
        var card = SRSCard()
        var leech = false
        for _ in 0..<8 {
            let out = SRS.review(card, rating: .again)
            card = out.card
            leech = out.leech
        }
        XCTAssertTrue(leech)
        XCTAssertEqual(card.lapses, 8)
    }

    func testIntervalLabels() {
        XCTAssertEqual(SRS.nextIntervalLabel(SRSCard(), rating: .again), "10 min")
        XCTAssertEqual(SRS.nextIntervalLabel(SRSCard(), rating: .good), "1 day")
        XCTAssertEqual(SRS.nextIntervalLabel(SRSCard(ease: 2.5, intervalDays: 7.5, reps: 3), rating: .good), "19 days")
        XCTAssertEqual(SRS.nextIntervalLabel(SRSCard(ease: 2.5, intervalDays: 40, reps: 4), rating: .good), "3 mo")
    }
}

final class ScoringTests: XCTestCase {

    private func q(_ id: String, _ type: String = "mcq", answer: String = "B") -> MarkableQuestion {
        MarkableQuestion(id: id, type: type, answer: answer, options: ["A", "B", "C", "D"], subject: "Polity", topic: "Fundamental Rights", difficulty: "medium")
    }

    func testNegativeMarkingOnObjectiveOnly() {
        let questions = [q("1"), q("2"), q("3"), q("4", "short", answer: "Due process")]
        let answers = [
            "1": GivenAnswer(chosen: "B"),
            "2": GivenAnswer(chosen: "A"),
            "3": GivenAnswer(chosen: nil),
            "4": GivenAnswer(chosen: "wrong words"),
        ]
        let summary = Scoring.mark(questions: questions, answers: answers, negative: 0.33)
        XCTAssertEqual(summary.correct, 1)
        XCTAssertEqual(summary.wrong, 2)
        XCTAssertEqual(summary.skipped, 1)
        XCTAssertEqual(summary.negative, 0.33, accuracy: 0.0001)
        XCTAssertEqual(summary.score, 0.67, accuracy: 0.0001)
        XCTAssertEqual(summary.maxScore, 4)
        XCTAssertEqual(summary.attempted, 3)
        XCTAssertEqual(summary.accuracy, 33.33, accuracy: 0.0001)
    }

    func testSkippedAnswersNeverNegative() {
        let questions = [q("1"), q("2")]
        let answers = ["1": GivenAnswer(chosen: ""), "2": GivenAnswer(chosen: nil)]
        let summary = Scoring.mark(questions: questions, answers: answers, negative: 0.25)
        XCTAssertEqual(summary.score, 0)
        XCTAssertEqual(summary.attempted, 0)
        XCTAssertEqual(summary.accuracy, 0)
    }
}
