import Flutter
import UIKit
import XCTest
@testable import Runner

class RunnerTests: XCTestCase {

  func testExample() {
    // If you add code to the Runner application, consider adding tests here.
    // See https://developer.apple.com/documentation/xctest for more information about using XCTest.
  }

  func testSessionGenerationRejectsOldAccountAndLogout() {
    let guardSession = CvSessionGuard()
    guardSession.update("account-a")
    let old = guardSession.generation
    XCTAssertTrue(guardSession.permits("account-a", generation: old))
    guardSession.update("account-b")
    XCTAssertFalse(guardSession.permits("account-a", generation: old))
    XCTAssertFalse(guardSession.permits("account-b", generation: old))
    guardSession.update(nil)
    XCTAssertFalse(guardSession.permits("account-b", generation: guardSession.generation))
  }

  func testReleaseURLPolicyRejectsTokensAndNonHTTPS() {
    XCTAssertTrue(PrivateCvOpener.permitsURL(URL(string: "https://api.example.invalid/api/cv")!))
    for value in ["http://api.example.invalid/api/cv", "file:///tmp/cv.pdf", "https://user:secret@api.example.invalid/api/cv", "https://api.example.invalid/api/cv?token=secret", "https://api.example.invalid/api/cv#secret"] {
      XCTAssertFalse(PrivateCvOpener.permitsURL(URL(string: value)!))
    }
  }

  func testAuthenticatedPDFAndRejectedResponses() {
    let renderer = UIGraphicsPDFRenderer(bounds: CGRect(x: 0, y: 0, width: 100, height: 100))
    let pdf = renderer.pdfData { context in context.beginPage(); "CV ficticio".draw(at: .zero, withAttributes: nil) }
    for (status, data, succeeds) in [(200, pdf, true), (401, pdf, false), (200, Data("not a PDF".utf8), false), (200, Data(repeating: 0, count: CvDownload.maxBytes + 1), false)] {
      let complete = expectation(description: "PDF \(status) \(data.count)")
      CvFixtureProtocol.status = status; CvFixtureProtocol.bytes = data
      let configuration = URLSessionConfiguration.ephemeral
      configuration.protocolClasses = [CvFixtureProtocol.self]
      let download = CvDownload(url: URL(string: "https://example.invalid/api/cv")!, token: "synthetic", configuration: configuration) { result in
        if case .success = result { XCTAssertTrue(succeeds) } else { XCTAssertFalse(succeeds) }
        complete.fulfill()
      }
      wait(for: [complete], timeout: 5)
      withExtendedLifetime(download) {}
    }
  }

}

private final class CvFixtureProtocol: URLProtocol {
  static var status = 200
  static var bytes = Data()
  override class func canInit(with request: URLRequest) -> Bool { true }
  override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
  override func startLoading() {
    XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer synthetic")
    client?.urlProtocol(self, didReceive: HTTPURLResponse(url: request.url!, statusCode: Self.status, httpVersion: nil, headerFields: ["Content-Type": "application/pdf"])!, cacheStoragePolicy: .notAllowed)
    client?.urlProtocol(self, didLoad: Self.bytes)
    client?.urlProtocolDidFinishLoading(self)
  }
  override func stopLoading() {}
}
