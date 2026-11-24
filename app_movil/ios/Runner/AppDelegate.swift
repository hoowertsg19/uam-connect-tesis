import Flutter
import UIKit
import QuickLook

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate {
  private var cvOpener: PrivateCvOpener?
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    cvOpener = PrivateCvOpener(messenger: engineBridge.applicationRegistrar.messenger())
  }
}

// Todo el estado y los callbacks se gestionan en el hilo principal.
final class CvSessionGuard {
  private(set) var generation = 0
  private var token: String?
  func update(_ value: String?) { generation += 1; token = value }
  func permits(_ value: String, generation expected: Int) -> Bool {
    return !value.isEmpty && token == value && generation == expected
  }
}

enum CvDownloadError: Error { case invalidResponse, tooLarge, interrupted }

final class CvDownload: NSObject, URLSessionDataDelegate {
  static let maxBytes = 5 * 1024 * 1024
  static let formats = [
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "image/jpeg": "jpg",
    "image/png": "png"
  ]
  struct Document { let bytes: Data; let fileExtension: String }
  private static let signatures: [String: [UInt8]] = [
    "pdf": [37, 80, 68, 70, 45],
    "docx": [80, 75, 3, 4],
    "jpg": [255, 216, 255],
    "png": [137, 80, 78, 71, 13, 10, 26, 10]
  ]
  private var fileExtension: String?
  private var data = Data()
  private var completion: ((Result<Document, Error>) -> Void)?
  private var session: URLSession?
  init(url: URL, token: String, configuration: URLSessionConfiguration = .ephemeral,
       completion: @escaping (Result<Document, Error>) -> Void) {
    self.completion = completion
    super.init()
    configuration.urlCache = nil
    configuration.httpCookieStorage = nil
    configuration.urlCredentialStorage = nil
    configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
    configuration.timeoutIntervalForRequest = 30
    configuration.timeoutIntervalForResource = 60
    let session = URLSession(configuration: configuration, delegate: self, delegateQueue: .main)
    self.session = session
    var request = URLRequest(url: url)
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    request.setValue(Self.formats.keys.sorted().joined(separator: ", "), forHTTPHeaderField: "Accept")
    session.dataTask(with: request).resume()
  }
  func cancel() { finish(.failure(CvDownloadError.interrupted)) }
  private func finish(_ result: Result<Document, Error>) {
    guard let callback = completion else { return }
    completion = nil
    session?.invalidateAndCancel()
    session = nil
    data.removeAll()
    callback(result)
  }
  // Nunca reenviar Authorization a un destino redirigido.
  func urlSession(_ session: URLSession, task: URLSessionTask,
                  willPerformHTTPRedirection response: HTTPURLResponse,
                  newRequest request: URLRequest,
                  completionHandler: @escaping (URLRequest?) -> Void) {
    completionHandler(nil)
  }
  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask,
                  didReceive response: URLResponse,
                  completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
    guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode),
          response.expectedContentLength <= Int64(Self.maxBytes),
          let type = response.mimeType?.lowercased(), let fileExtension = Self.formats[type] else {
      completionHandler(.cancel); finish(.failure(CvDownloadError.invalidResponse)); return
    }
    self.fileExtension = fileExtension
    completionHandler(.allow)
  }
  func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive chunk: Data) {
    guard data.count + chunk.count <= Self.maxBytes else { finish(.failure(CvDownloadError.tooLarge)); return }
    data.append(chunk)
  }
  func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
    if let error = error { finish(.failure(error)); return }
    guard let fileExtension, let signature = Self.signatures[fileExtension],
          data.starts(with: signature) else {
      finish(.failure(CvDownloadError.invalidResponse)); return
    }
    finish(.success(Document(bytes: data, fileExtension: fileExtension)))
  }
}

final class PrivateCvOpener: NSObject, QLPreviewControllerDataSource, QLPreviewControllerDelegate {
  private let guardSession = CvSessionGuard()
  private var channel: FlutterMethodChannel?
  private var download: CvDownload?
  private var file: URL?
  private weak var preview: QLPreviewController?
  private var expiry: Timer?
  private let directory = FileManager.default.temporaryDirectory.appendingPathComponent("uam_private_cvs", isDirectory: true)

  static func permitsURL(_ url: URL, allowHTTP: Bool = false) -> Bool {
    return (url.scheme == "https" || (allowHTTP && url.scheme == "http"))
      && url.host != nil && url.user == nil && url.password == nil && url.query == nil && url.fragment == nil
  }
  init(messenger: FlutterBinaryMessenger) {
    super.init()
    let channel = FlutterMethodChannel(name: "uam_connect/cv_opener", binaryMessenger: messenger)
    self.channel = channel
    channel.setMethodCallHandler { [weak self] call, result in
      guard let self = self else { result(FlutterError(code: "UNAVAILABLE", message: "No se pudo abrir el CV.", details: nil)); return }
      let args = call.arguments as? [String: Any]
      switch call.method {
      case "setSession":
        self.guardSession.update(args?["token"] as? String)
        self.download?.cancel(); self.download = nil
        self.preview?.dismiss(animated: false)
        self.cleanPreview()
        result(nil)
      case "openUrl": self.open(args ?? [:], result: result)
      default: result(FlutterMethodNotImplemented)
      }
    }
    // Limpia solamente los archivos de CV de su directorio privado.
    if let oldFiles = try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil) {
      for old in oldFiles where CvDownload.formats.values.contains(old.pathExtension) { try? FileManager.default.removeItem(at: old) }
    }
  }
  private func open(_ args: [String: Any], result: @escaping FlutterResult) {
    guard download == nil, preview == nil else { result(FlutterError(code: "BUSY", message: "Cierra el CV actual antes de abrir otro.", details: nil)); return }
    #if DEBUG
    let allowHTTP = true
    #else
    let allowHTTP = false
    #endif
    guard let raw = args["url"] as? String, let url = URL(string: raw),
          Self.permitsURL(url, allowHTTP: allowHTTP),
          let token = args["authToken"] as? String,
          guardSession.permits(token, generation: guardSession.generation) else {
      result(FlutterError(code: "SESSION_REQUIRED", message: "Inicia sesión nuevamente para abrir el CV.", details: nil)); return
    }
    let generation = guardSession.generation
    download = CvDownload(url: url, token: token) { [weak self] outcome in
      guard let self = self else { result(false); return }
      self.download = nil
      guard self.guardSession.permits(token, generation: generation) else {
        result(FlutterError(code: "SESSION_CHANGED", message: "La sesión cambió durante la descarga.", details: nil)); return
      }
      do {
        let document = try outcome.get()
        try FileManager.default.createDirectory(at: self.directory, withIntermediateDirectories: true,
          attributes: [.protectionKey: FileProtectionType.complete])
        let target = self.directory.appendingPathComponent(UUID().uuidString).appendingPathExtension(document.fileExtension)
        try document.bytes.write(to: target, options: [.atomic, .completeFileProtection])
        self.file = target
        var resource = URLResourceValues(); resource.isExcludedFromBackup = true
        var protectedTarget = target; try protectedTarget.setResourceValues(resource)
        guard var presenter = UIApplication.shared.connectedScenes
          .compactMap({ $0 as? UIWindowScene }).filter({ $0.activationState == .foregroundActive })
          .flatMap({ $0.windows }).first(where: { $0.isKeyWindow })?.rootViewController else {
          self.cleanPreview(); result(false); return
        }
        while let presented = presenter.presentedViewController { presenter = presented }
        let preview = QLPreviewController(); preview.dataSource = self; preview.delegate = self
        self.preview = preview
        presenter.present(preview, animated: true) {
          result(self.guardSession.permits(token, generation: generation))
        }
        self.expiry = Timer.scheduledTimer(withTimeInterval: 15 * 60, repeats: false) { [weak self] _ in
          self?.preview?.dismiss(animated: true); self?.cleanPreview()
        }
      } catch {
        self.cleanPreview()
        result(FlutterError(code: "OPEN_CV_FAILED", message: "No se pudo descargar un CV válido. Revisa la conexión o inicia sesión nuevamente.", details: nil))
      }
    }
  }
  private func cleanPreview() {
    expiry?.invalidate(); expiry = nil
    if let target = file, target.deletingLastPathComponent() == directory, CvDownload.formats.values.contains(target.pathExtension) {
      try? FileManager.default.removeItem(at: target)
    }
    file = nil; preview = nil
  }
  func numberOfPreviewItems(in controller: QLPreviewController) -> Int { file == nil ? 0 : 1 }
  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
    return (file ?? directory.appendingPathComponent("unavailable.pdf")) as NSURL
  }
  func previewControllerDidDismiss(_ controller: QLPreviewController) { cleanPreview() }
}
