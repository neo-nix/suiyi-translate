// Run from the project root on macOS: swift scripts/generate-icons.swift
import AppKit

for size in [16, 48, 128] {
    // Draw at 4× and resample so the smallest toolbar icon stays crisp.
    let canvas = size * 4
    let side = CGFloat(canvas)
    let bitmap = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: canvas, pixelsHigh: canvas,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
        isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0,
        bitsPerPixel: 0
    )!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
    NSColor(srgbRed: 40 / 255, green: 103 / 255, blue: 90 / 255, alpha: 1).setFill()
    NSBezierPath(
        roundedRect: NSRect(x: 0, y: 0, width: side, height: side),
        xRadius: side * 0.22, yRadius: side * 0.22
    ).fill()
    let text = "译" as NSString
    let attributes: [NSAttributedString.Key: Any] = [
        .font: NSFont.systemFont(ofSize: side * 0.65, weight: .semibold),
        .foregroundColor: NSColor(srgbRed: 245 / 255, green: 244 / 255, blue: 239 / 255, alpha: 1)
    ]
    let bounds = text.size(withAttributes: attributes)
    text.draw(at: NSPoint(x: (side - bounds.width) / 2, y: (side - bounds.height) / 2), withAttributes: attributes)
    NSGraphicsContext.restoreGraphicsState()

    let source = NSImage(size: NSSize(width: side, height: side))
    source.addRepresentation(bitmap)
    let output = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size,
        bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
        isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0,
        bitsPerPixel: 0
    )!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: output)
    NSGraphicsContext.current?.imageInterpolation = .high
    source.draw(in: NSRect(x: 0, y: 0, width: size, height: size))
    NSGraphicsContext.restoreGraphicsState()
    try output.representation(using: .png, properties: [:])!.write(
        to: URL(fileURLWithPath: "public/icons/\(size).png")
    )
}
