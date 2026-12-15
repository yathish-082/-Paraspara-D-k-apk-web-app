import Foundation

/// Small async/await client for the StudyAI API. The backend uses a signed
/// HttpOnly session cookie, which URLSession stores and sends automatically.

public enum APIError: Error, LocalizedError {
    case invalidURL
    case http(status: Int, message: String?)
    case transport(Error)
    case decoding(Error)

    public var errorDescription: String? {
        switch self {
        case .invalidURL: return "The server address is not valid."
        case let .http(status, message): return message ?? "The server replied with status \(status)."
        case let .transport(error): return "Could not reach the server: \(error.localizedDescription)"
        case let .decoding(error): return "Unexpected response: \(error.localizedDescription)"
        }
    }
}

private struct ErrorEnvelope: Decodable { let error: String? }

public actor APIClient {
    public let baseURL: URL
    private let session: URLSession
    private let decoder: JSONDecoder

    public init(baseURL: URL, session: URLSession = .shared) {
        self.baseURL = baseURL
        self.session = session
        let d = JSONDecoder()
        d.keyDecodingStrategy = .useDefaultKeys
        self.decoder = d
    }

    public func get<T: Decodable>(_ path: String, as type: T.Type) async throws -> T {
        try await send(method: "GET", path: path, body: Optional<Data>.none, as: T.self)
    }

    public func post<T: Decodable, B: Encodable>(_ path: String, body: B, as type: T.Type) async throws -> T {
        let data = try JSONEncoder().encode(body)
        return try await send(method: "POST", path: path, body: data, as: T.self)
    }

    private func send<T: Decodable>(method: String, path: String, body: Data?, as type: T.Type) async throws -> T {
        guard let url = URL(string: path, relativeTo: baseURL) else { throw APIError.invalidURL }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.timeoutInterval = 20
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw APIError.transport(error)
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.http(status: 0, message: nil) }
        guard (200..<300).contains(http.statusCode) else {
            let message = try? decoder.decode(ErrorEnvelope.self, from: data).error
            throw APIError.http(status: http.statusCode, message: message)
        }
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            throw APIError.decoding(error)
        }
    }

    // MARK: - Endpoints used by a native client

    public func me() async throws -> MeResponse {
        try await get("/api/auth/me", as: MeResponse.self)
    }

    public func signIn(email: String, password: String) async throws -> MeResponse {
        struct Body: Encodable { let email: String; let password: String }
        struct Envelope: Decodable { let user: AppUser? }
        let result = try await post("/api/auth/login", body: Body(email: email, password: password), as: Envelope.self)
        return MeResponse(user: result.user, streak: nil, dueCards: nil, unread: nil, attempts: nil, guestLimitReached: nil)
    }

    public func ask(question: String) async throws -> AskResponse {
        struct Body: Encodable { let question: String }
        return try await post("/api/ask", body: Body(question: question), as: AskResponse.self)
    }
}
