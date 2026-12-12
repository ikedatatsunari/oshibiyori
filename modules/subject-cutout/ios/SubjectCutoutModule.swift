import CoreImage
import ExpoModulesCore
import UIKit
import Vision

/// 写真アプリの「被写体を持ち上げる」と同じ Vision の仕組みで、主役を透過PNGに切り抜く（iOS 17+）
public class SubjectCutoutModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SubjectCutout")

    // 落ちた原因（ネイティブ例外）をファイルに残し、次回起動時に画面で見られるようにする
    OnCreate {
      NSSetUncaughtExceptionHandler { e in
        let text = "\(e.name.rawValue)\n\(e.reason ?? "")\n\(e.callStackSymbols.prefix(25).joined(separator: "\n"))"
        try? text.write(to: SubjectCutoutModule.crashFile, atomically: true, encoding: .utf8)
      }
    }

    Function("takeLastCrash") { () -> String? in
      let url = SubjectCutoutModule.crashFile
      guard let s = try? String(contentsOf: url, encoding: .utf8) else { return nil }
      try? FileManager.default.removeItem(at: url)
      return s
    }

    Function("isAvailable") { () -> Bool in
      if #available(iOS 17.0, *) {
        #if targetEnvironment(simulator)
          return false
        #else
          return true
        #endif
      }
      return false
    }

    AsyncFunction("cutout") { (uri: String, promise: Promise) in
      DispatchQueue.global(qos: .userInitiated).async {
        guard #available(iOS 17.0, *) else {
          promise.reject("ERR_UNAVAILABLE", "iOS 17 以上が必要です")
          return
        }
        do {
          let out = try Self.run(uri: uri)
          promise.resolve(out)
        } catch let e as CutoutError {
          promise.reject(e.code, e.message)
        } catch {
          promise.reject("ERR_CUTOUT", error.localizedDescription)
        }
      }
    }
  }

  static var crashFile: URL {
    FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("last-native-crash.txt")
  }

  struct CutoutError: Error {
    let code: String
    let message: String
  }

  /// 向きを正して、長辺 maxSide 以下に縮める
  static func upright(_ image: UIImage, maxSide: CGFloat) -> CGImage? {
    let scale = min(1, maxSide / max(image.size.width, image.size.height))
    let size = CGSize(width: floor(image.size.width * scale), height: floor(image.size.height * scale))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let rendered = UIGraphicsImageRenderer(size: size, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: size))
    }
    return rendered.cgImage
  }

  @available(iOS 17.0, *)
  static func run(uri: String) throws -> [String: Any] {
    let url: URL
    if uri.hasPrefix("file://") || uri.contains("://") {
      guard let u = URL(string: uri) else { throw CutoutError(code: "ERR_URI", message: "画像の場所が正しくありません") }
      url = u
    } else {
      url = URL(fileURLWithPath: uri)
    }
    guard let data = try? Data(contentsOf: url), let image = UIImage(data: data), let cg = upright(image, maxSide: 1600) else {
      throw CutoutError(code: "ERR_READ", message: "画像を読み込めませんでした")
    }
    let handler = VNImageRequestHandler(cgImage: cg, options: [:])
    let request = VNGenerateForegroundInstanceMaskRequest()
    try handler.perform([request])
    guard let result = request.results?.first, !result.allInstances.isEmpty else {
      throw CutoutError(code: "ERR_NO_SUBJECT", message: "切り抜ける被写体が見つかりませんでした")
    }
    let buffer = try result.generateMaskedImage(ofInstances: result.allInstances, from: handler, croppedToInstancesExtent: true)
    let ci = CIImage(cvPixelBuffer: buffer)
    let ctx = CIContext()
    guard let outCG = ctx.createCGImage(ci, from: ci.extent) else {
      throw CutoutError(code: "ERR_RENDER", message: "切り抜き画像を作れませんでした")
    }
    guard let png = UIImage(cgImage: outCG).pngData() else {
      throw CutoutError(code: "ERR_ENCODE", message: "切り抜き画像を保存できませんでした")
    }
    let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("cutout", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    let file = dir.appendingPathComponent(UUID().uuidString + ".png")
    try png.write(to: file)
    return ["uri": file.absoluteString, "width": outCG.width, "height": outCG.height]
  }
}
