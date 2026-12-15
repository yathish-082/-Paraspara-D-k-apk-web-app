import Foundation

// Codable mirrors of the JSON payloads returned by the StudyAI Next.js API.
// Any field the web app adds later decodes as nil; nothing throws for extras.

public struct AppUser: Codable, Equatable, Sendable {
    public let id: String
    public let name: String
    public let email: String?
    public let plan: String?
    public let isGuest: Bool?

    enum CodingKeys: String, CodingKey {
        case id, name, email, plan
        case isGuest = "is_guest"
    }
}

public struct Streak: Codable, Equatable, Sendable {
    public let current: Int
    public let longest: Int
    public let xp: Int
    public let weeklyGoal: Int?

    enum CodingKeys: String, CodingKey {
        case current, longest, xp
        case weeklyGoal = "weekly_goal"
    }
}

public struct MeResponse: Codable, Equatable, Sendable {
    public let user: AppUser?
    public let streak: Streak?
    public let dueCards: Int?
    public let unread: Int?
    public let attempts: Int?
    public let guestLimitReached: Bool?

    enum CodingKeys: String, CodingKey {
        case user, streak, dueCards, unread, attempts, guestLimitReached
    }
}

public struct Flashcard: Codable, Equatable, Sendable {
    public let id: String
    public let front: String
    public let back: String
    public let ease: Double
    public let intervalDays: Double
    public let reps: Int
    public let lapses: Int
    public let due: String
    public let state: String
}

public struct AskResponse: Codable, Equatable, Sendable {
    public let answer: String?
    public let citations: [String]?
    public let engine: String?
}
