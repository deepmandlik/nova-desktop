// Turns speech into words for Nova. Runs only while the microphone button is on.
// Prints one JSON object per line: {"text": "..."} while you speak, then {"text": "...", "done": true}.
// On stdin: "stop" finishes and keeps the words. Closing stdin ends the program.
import AVFoundation
import Foundation
import Speech

setbuf(stdout, nil)
func put(_ d: [String: Any]) {
  if let j = try? JSONSerialization.data(withJSONObject: d), let s = String(data: j, encoding: .utf8) { print(s) }
}
func fail(_ code: String) -> Never { put(["error": code, "done": true]); exit(0) }

let args = CommandLine.arguments
if args.contains("--check") { put(["speech": SFSpeechRecognizer.authorizationStatus().rawValue, "mic": AVCaptureDevice.authorizationStatus(for: .audio).rawValue]); exit(0) }

let engine = AVAudioEngine()
let request = SFSpeechAudioBufferRecognitionRequest()
var task: SFSpeechRecognitionTask?
var loudest: Float = 0, sent = Date(timeIntervalSince1970: 0)
let hold = CommandLine.arguments.contains("hold")  // Space is held down: only letting go ends it
var words = "", changed = Date(), started = Date(), ending = false

func finish() {
  if ending { return }
  ending = true
  engine.stop(); engine.inputNode.removeTap(onBus: 0); request.endAudio()
  // The last words can still improve for a moment.
  DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) { put(["text": words, "done": true]); exit(0) }
}

func listen() {
  let locale = Locale(identifier: args.count > 1 && args[1].hasPrefix("en") ? args[1] : "en-US")
  guard let recognizer = SFSpeechRecognizer(locale: locale) ?? SFSpeechRecognizer(locale: Locale(identifier: "en-US")), recognizer.isAvailable else { fail("unavailable") }
  // Only on this Mac: what you say never leaves it.
  guard recognizer.supportsOnDeviceRecognition else { fail("no_local_speech") }
  request.requiresOnDeviceRecognition = true
  request.shouldReportPartialResults = true
  request.contextualStrings = ["Nova", "analyse", "order block", "support", "resistance", "RSI", "EMA", "Nifty", "Titan", "Reliance", "Nvidia", "Bitcoin", "Pine Script", "strategy"]
  let input = engine.inputNode, format = input.outputFormat(forBus: 0)
  guard format.sampleRate > 0, format.channelCount > 0 else { fail("no_mic") }
  input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
    request.append(buffer)
    // How loud you are, 0 to 1, about 14 times a second: it moves the bars on screen.
    guard let d = buffer.floatChannelData?[0], buffer.frameLength > 0 else { return }
    var sum: Float = 0
    for i in 0..<Int(buffer.frameLength) { sum += d[i] * d[i] }
    let db = 20 * log10(max((sum / Float(buffer.frameLength)).squareRoot(), 1e-6)), level = max(0, min(1, (db + 52) / 40))
    DispatchQueue.main.async {
      loudest = max(loudest, level)
      if !ending, Date().timeIntervalSince(sent) >= 0.07 { put(["level": (Double(loudest) * 100).rounded() / 100]); loudest = 0; sent = Date() }
    }
  }
  engine.prepare()
  do { try engine.start() } catch { fail("no_mic") }
  started = Date(); changed = Date()
  put(["ready": true])
  task = recognizer.recognitionTask(with: request) { result, error in
    DispatchQueue.main.async {
      if let r = result, !r.bestTranscription.formattedString.isEmpty, r.bestTranscription.formattedString != words {
        words = r.bestTranscription.formattedString; changed = Date(); put(["text": words])
      }
      if result?.isFinal == true || error != nil { if words.isEmpty && !ending { fail("nothing") } else { finish() } }
    }
  }
  Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { _ in
    let quiet = Date().timeIntervalSince(changed)
    if hold ? Date().timeIntervalSince(started) > 60 : words.isEmpty ? quiet > 8 : quiet > 1.6 || Date().timeIntervalSince(started) > 45 { if words.isEmpty { fail("nothing") } else { finish() } }
  }
}

Thread.detachNewThread {
  while let line = readLine() { if line == "stop" { DispatchQueue.main.async { finish() } } }
  exit(0)
}
SFSpeechRecognizer.requestAuthorization { status in
  guard status == .authorized else { fail("speech_denied") }
  AVCaptureDevice.requestAccess(for: .audio) { ok in
    guard ok else { fail("mic_denied") }
    DispatchQueue.main.async { listen() }
  }
}
RunLoop.main.run()
