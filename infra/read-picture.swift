// Prints the words in a picture of a phone's screen, each with how far down it is, from 0 to 100.
// It uses the simple reader, which knows no Arabic but runs on GitHub's Macs too.
// Usage: swift read-picture.swift picture.png
import AppKit
import Vision

let file = CommandLine.arguments[1]
guard let image = NSImage(contentsOfFile: file)?.cgImage(forProposedRect: nil, context: nil, hints: nil)
else { fatalError("No picture at \(file)") }
let request = VNRecognizeTextRequest()
request.recognitionLevel = .fast
request.usesCPUOnly = true
try VNImageRequestHandler(cgImage: image).perform([request])
for line in request.results ?? [] {
  guard let words = line.topCandidates(1).first?.string else { continue }
  print(Int((1 - line.boundingBox.maxY) * 100), words)
}
