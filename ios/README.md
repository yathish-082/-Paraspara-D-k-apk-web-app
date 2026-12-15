# StudyAIKit — iOS companion kit (Swift source)

A small Swift package that mirrors the StudyAI rules on Apple platforms:

| File | What it does |
|---|---|
| `Sources/StudyAIKit/SRS.swift` | Swift port of `src/lib/engine/srs.ts` (four-button SM-2, leech at 8 lapses, retention estimate) |
| `Sources/StudyAIKit/Scoring.swift` | Swift port of `markAttempt()` (negative marking on objective questions only) |
| `Sources/StudyAIKit/Models.swift` | Codable mirrors of `/api/auth/me`, flashcards, Ask responses |
| `Sources/StudyAIKit/APIClient.swift` | Async/await client (cookie session handled by `URLSession`) |
| `Tests/StudyAIKitTests/SRSTests.swift` | XCTest parity checks against the TypeScript engine |

## Why this is not inside the APK

The request asked for Swift as one of the implementation languages, and for an
Android APK. Those are different toolchains: Swift cannot be compiled into an
Android APK, and this Windows machine has neither Xcode nor a Swift compiler.
So the Swift code ships as a ready-to-open package:

```bash
# on a Mac with Xcode 15+
cd ios/StudyAIKit
swift test            # runs the parity tests
```

On iPhone today the product is used through Safari + "Add to Home Screen"
(the PWA in `public/manifest.webmanifest`). When a native iOS app is funded,
this package is the starting point: paste in the SwiftUI screens and point
`APIClient` at the same server used by the web app and the Android APK.
