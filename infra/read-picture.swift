// Prints the words in a picture of a phone's screen, each with how far down it is, from 0 to 100.
// Usage: swift read-picture.swift picture.png [language]
import AppKit
import Vision

let file = CommandLine.arguments[1]
let language = CommandLine.arguments.count > 2 ? CommandLine.arguments[2] : "en-US"
guard let image = NSImage(contentsOfFile: file)?.cgImage(forProposedRect: nil, context: nil, hints: nil)
else { fatalError("No picture at \(file)") }
let request = VNRecognizeTextRequest()
request.recognitionLanguages = [language]
try VNImageRequestHandler(cgImage: image).perform([request])
for line in request.results ?? [] {
  guard let words = line.topCandidates(1).first?.string else { continue }
  print(Int((1 - line.boundingBox.maxY) * 100), words)
}
