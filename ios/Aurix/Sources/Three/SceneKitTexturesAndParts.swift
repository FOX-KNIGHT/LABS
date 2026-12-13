import AurixCore
import SceneKit
import SwiftUI
import UIKit

enum SceneKitAssetBuilder {
    static func makeGridImage(darkTheme: Bool, sizeCm: Int, showGrid: Bool) -> UIImage {
        let px = 512
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: px, height: px))
        return renderer.image { ctx in
            let bg = darkTheme ? UIColor(red: 0.068, green: 0.088, blue: 0.130, alpha: 1) : UIColor(red: 0.90, green: 0.92, blue: 0.95, alpha: 1)
            bg.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: px, height: px))
            guard showGrid else { return }

            let minorCol = darkTheme ? UIColor(red: 0.13, green: 0.17, blue: 0.25, alpha: 1) : UIColor(red: 0.80, green: 0.84, blue: 0.90, alpha: 1)
            let majorCol = darkTheme ? UIColor(red: 0.22, green: 0.30, blue: 0.44, alpha: 1) : UIColor(red: 0.65, green: 0.72, blue: 0.82, alpha: 1)

            let cg = ctx.cgContext
            let step = Double(px) / Double(max(4, sizeCm))
            for i in 0...sizeCm {
                let p = CGFloat(Double(i) * step)
                let major = (i - sizeCm / 2) % 5 == 0
                cg.setStrokeColor((major ? majorCol : minorCol).cgColor)
                cg.setLineWidth(major ? 2.0 : 0.8)
                cg.move(to: CGPoint(x: p, y: 0))
                cg.addLine(to: CGPoint(x: p, y: CGFloat(px)))
                cg.strokePath()
                cg.move(to: CGPoint(x: 0, y: p))
                cg.addLine(to: CGPoint(x: CGFloat(px), y: p))
                cg.strokePath()
            }
        }
    }

    static func esp32DecalImage() -> UIImage {
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: 256, height: 256))
        return renderer.image { ctx in
            UIColor(red: 0.64, green: 0.67, blue: 0.71, alpha: 1).setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 256, height: 256))
            let style = NSMutableParagraphStyle()
            style.alignment = .center
            let titleAttrs: [NSAttributedString.Key: Any] = [
                .font: UIFont.systemFont(ofSize: 28, weight: .black),
                .foregroundColor: UIColor(white: 0.18, alpha: 0.88),
                .paragraphStyle: style,
            ]
            let subAttrs: [NSAttributedString.Key: Any] = [
                .font: UIFont.monospacedSystemFont(ofSize: 15, weight: .bold),
                .foregroundColor: UIColor(white: 0.22, alpha: 0.8),
                .paragraphStyle: style,
            ]
            NSString(string: "ESP-WROOM-32").draw(in: CGRect(x: 8, y: 84, width: 240, height: 40), withAttributes: titleAttrs)
            NSString(string: "Wi-Fi + BLE 240MHz").draw(in: CGRect(x: 8, y: 132, width: 240, height: 24), withAttributes: subAttrs)
        }
    }

    static func oledScreenImage() -> UIImage {
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: 256, height: 128))
        return renderer.image { ctx in
            UIColor(red: 0.03, green: 0.05, blue: 0.08, alpha: 1).setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 256, height: 128))
            let hdr: [NSAttributedString.Key: Any] = [
                .font: UIFont.monospacedSystemFont(ofSize: 22, weight: .black),
                .foregroundColor: UIColor(red: 0.35, green: 0.78, blue: 1.0, alpha: 1),
            ]
            let body: [NSAttributedString.Key: Any] = [
                .font: UIFont.monospacedSystemFont(ofSize: 18, weight: .bold),
                .foregroundColor: UIColor(red: 0.82, green: 0.94, blue: 1.0, alpha: 1),
            ]
            NSString(string: "AURIX OLED 0x3C").draw(at: CGPoint(x: 16, y: 16), withAttributes: hdr)
            NSString(string: "Temp: 24.6 C").draw(at: CGPoint(x: 16, y: 54), withAttributes: body)
            NSString(string: "Node: ONLINE").draw(at: CGPoint(x: 16, y: 86), withAttributes: body)
        }
    }

    static func keypadFaceImage() -> UIImage {
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: 256, height: 256))
        return renderer.image { ctx in
            UIColor(red: 0.14, green: 0.16, blue: 0.21, alpha: 1).setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 256, height: 256))
            let keys = [["1","2","3","A"],["4","5","6","B"],["7","8","9","C"],["*","0","#","D"]]
            let style = NSMutableParagraphStyle()
            style.alignment = .center
            for r in 0..<4 {
                for c in 0..<4 {
                    let rect = CGRect(x: 14 + c * 58, y: 14 + r * 58, width: 48, height: 48)
                    let isCol = c == 3 || (r == 3 && c != 1)
                    (isCol ? UIColor(red: 0.72, green: 0.24, blue: 0.24, alpha: 1) : UIColor(red: 0.22, green: 0.38, blue: 0.68, alpha: 1)).setFill()
                    UIBezierPath(roundedRect: rect, cornerRadius: 8).fill()
                    let attrs: [NSAttributedString.Key: Any] = [
                        .font: UIFont.systemFont(ofSize: 24, weight: .bold),
                        .foregroundColor: UIColor.white,
                        .paragraphStyle: style,
                    ]
                    NSString(string: keys[r][c]).draw(in: rect.offsetBy(dx: 0, dy: 10), withAttributes: attrs)
                }
            }
        }
    }

    static func breadboardFaceImage() -> UIImage {
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: 512, height: 256))
        return renderer.image { ctx in
            UIColor(red: 0.94, green: 0.92, blue: 0.86, alpha: 1).setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 512, height: 256))
            let cg = ctx.cgContext
            cg.setStrokeColor(UIColor.systemRed.cgColor)
            cg.setLineWidth(4)
            cg.move(to: CGPoint(x: 16, y: 18)); cg.addLine(to: CGPoint(x: 496, y: 18)); cg.strokePath()
            cg.move(to: CGPoint(x: 16, y: 222)); cg.addLine(to: CGPoint(x: 496, y: 222)); cg.strokePath()
            cg.setStrokeColor(UIColor.systemBlue.cgColor)
            cg.move(to: CGPoint(x: 16, y: 34)); cg.addLine(to: CGPoint(x: 496, y: 34)); cg.strokePath()
            cg.move(to: CGPoint(x: 16, y: 238)); cg.addLine(to: CGPoint(x: 496, y: 238)); cg.strokePath()
            UIColor(white: 0.78, alpha: 1).setFill()
            ctx.fill(CGRect(x: 0, y: 120, width: 512, height: 16))
        }
    }

    static func addShadowDisc(to parent: SCNNode, rx: Float, rz: Float) {
        let g = SCNCylinder(radius: 1.0, height: 0.005)
        let m = SCNMaterial()
        m.diffuse.contents = UIColor(white: 0, alpha: 0.16)
        g.materials = [m]
        let n = SCNNode(geometry: g)
        n.position = SCNVector3(0, 0.032, 0)
        n.scale = SCNVector3(rx, 1, rz)
        parent.addChildNode(n)
    }

    static func addBox(to parent: SCNNode, pos: (Float, Float, Float), size: (Float, Float, Float), color: UIColor, metalness: CGFloat = 0.08, roughness: CGFloat = 0.45, name: String? = nil) {
        let g = SCNBox(width: CGFloat(size.0), height: CGFloat(size.1), length: CGFloat(size.2), chamferRadius: 0.018)
        let m = SCNMaterial()
        m.diffuse.contents = color
        m.metalness.contents = metalness
        m.roughness.contents = roughness
        g.materials = [m]
        let n = SCNNode(geometry: g)
        n.name = name
        n.position = SCNVector3(pos.0, pos.1, pos.2)
        parent.addChildNode(n)
    }

    static func addTexturedTopBox(to parent: SCNNode, pos: (Float, Float, Float), size: (Float, Float, Float), baseColor: UIColor, topImage: UIImage, name: String? = nil) {
        let g = SCNBox(width: CGFloat(size.0), height: CGFloat(size.1), length: CGFloat(size.2), chamferRadius: 0.015)
        let side = SCNMaterial(); side.diffuse.contents = baseColor
        let top = SCNMaterial(); top.diffuse.contents = topImage; top.roughness.contents = 0.35
        // SCNBox material indices: 0 front, 1 right, 2 back, 3 left, 4 top, 5 bottom
        g.materials = [side, side, side, side, top, side]
        let n = SCNNode(geometry: g)
        n.name = name
        n.position = SCNVector3(pos.0, pos.1, pos.2)
        parent.addChildNode(n)
    }

    static func addCyl(to parent: SCNNode, pos: (Float, Float, Float), r: CGFloat, h: CGFloat, color: UIColor, metalness: CGFloat = 0.45, roughness: CGFloat = 0.32, euler: (Float, Float, Float) = (0, 0, 0), name: String? = nil) {
        let g = SCNCylinder(radius: r, height: h)
        let m = SCNMaterial()
        m.diffuse.contents = color
        m.metalness.contents = metalness
        m.roughness.contents = roughness
        g.materials = [m]
        let n = SCNNode(geometry: g)
        n.name = name
        n.position = SCNVector3(pos.0, pos.1, pos.2)
        n.eulerAngles = SCNVector3(euler.0, euler.1, euler.2)
        parent.addChildNode(n)
    }

    static func buildPartNode(
        into parent: SCNNode,
        partId: String,
        instanceId: String? = nil,
        pins: [PinGuide] = [],
        activeGpios: Set<String> = [],
        warnGpios: Set<String> = [],
        errorGpios: Set<String> = [],
        pendingTapSource: String? = nil
    ) {
        let gold = UIColor(red: 0.90, green: 0.74, blue: 0.25, alpha: 1)
        let bluePcb = UIColor(red: 0.11, green: 0.37, blue: 0.72, alpha: 1)
        let darkPcb = UIColor(red: 0.10, green: 0.12, blue: 0.16, alpha: 1)
        let greenPcb = UIColor(red: 0.12, green: 0.45, blue: 0.25, alpha: 1)
        let tag = instanceId.map { "body:\($0)" }

        switch partId {
        case "esp32":
            addShadowDisc(to: parent, rx: 1.5, rz: 2.75)
            addBox(to: parent, pos: (0, 0.20, 0), size: (2.8, 0.16, 5.15), color: darkPcb, name: tag)
            addTexturedTopBox(to: parent, pos: (0, 0.42, -1.25), size: (1.8, 0.28, 1.6), baseColor: UIColor(white: 0.74, alpha: 1), topImage: esp32DecalImage())
            addBox(to: parent, pos: (0, 0.36, 2.38), size: (0.78, 0.22, 0.52), color: UIColor(white: 0.85, alpha: 1), metalness: 0.85)
            addBox(to: parent, pos: (-0.55, 0.32, 2.02), size: (0.28, 0.12, 0.22), color: .darkGray)
            addBox(to: parent, pos: (0.55, 0.32, 2.02), size: (0.28, 0.12, 0.22), color: .darkGray)
            addCyl(to: parent, pos: (0.68, 0.30, 1.72), r: 0.06, h: 0.04, color: .systemBlue, metalness: 0.1)
            let left = ["EN", "GPIO36", "GPIO39", "GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO12", "GPIO13", "GND_L", "VIN"]
            let right = ["GPIO23", "GPIO22", "GPIO1", "GPIO3", "GPIO21", "GPIO19", "GPIO18", "GPIO5", "GPIO17", "GPIO16", "GPIO4", "GPIO2", "GPIO15", "GND_R", "3V3"]
            for i in 0..<15 {
                let z = -1.55 + Float(i) * 0.254
                let lRef = left[i]
                let rRef = right[i]
                let lNorm = lRef == "GND_L" ? "GND" : lRef
                let rNorm = rRef == "GND_R" ? "GND" : rRef
                let lc: UIColor = errorGpios.contains(lNorm) ? .systemRed : (warnGpios.contains(lNorm) ? .systemYellow : (activeGpios.contains(lNorm) ? .systemCyan : gold))
                let rc: UIColor = errorGpios.contains(rNorm) ? .systemRed : (warnGpios.contains(rNorm) ? .systemYellow : (activeGpios.contains(rNorm) ? .systemCyan : gold))
                addCyl(to: parent, pos: (-1.27, 0.39, z), r: pendingTapSource == lRef ? 0.085 : 0.055, h: 0.34, color: pendingTapSource == lRef ? .white : lc, name: "esp:\(lRef)")
                addCyl(to: parent, pos: (1.27, 0.39, z), r: pendingTapSource == rRef ? 0.085 : 0.055, h: 0.34, color: pendingTapSource == rRef ? .white : rc, name: "esp:\(rRef)")
            }

        case "hcsr04":
            addShadowDisc(to: parent, rx: 2.35, rz: 0.75)
            addBox(to: parent, pos: (0, 0.45, 0), size: (4.5, 2.0, 0.16), color: bluePcb, name: tag)
            addCyl(to: parent, pos: (-1.28, 0.65, 0.55), r: 0.78, h: 1.1, color: UIColor(white: 0.80, alpha: 1), metalness: 0.85, euler: (.pi / 2, 0, 0), name: tag)
            addCyl(to: parent, pos: (1.28, 0.65, 0.55), r: 0.78, h: 1.1, color: UIColor(white: 0.80, alpha: 1), metalness: 0.85, euler: (.pi / 2, 0, 0), name: tag)
            addBox(to: parent, pos: (0, 0.55, 0.12), size: (0.45, 0.22, 0.12), color: UIColor(white: 0.85, alpha: 1), metalness: 0.8)

        case "sg90":
            addShadowDisc(to: parent, rx: 1.35, rz: 0.75)
            let sgBlue = UIColor(red: 0.18, green: 0.44, blue: 0.84, alpha: 0.92)
            addBox(to: parent, pos: (0, 0.55, 0), size: (2.25, 1.85, 1.22), color: sgBlue, name: tag)
            addBox(to: parent, pos: (0, 1.05, 0), size: (3.2, 0.16, 1.22), color: sgBlue, name: tag)
            addCyl(to: parent, pos: (0.48, 1.55, 0), r: 0.48, h: 0.32, color: UIColor(red: 0.14, green: 0.36, blue: 0.72, alpha: 1))
            addBox(to: parent, pos: (0.92, 1.72, 0), size: (1.6, 0.14, 0.38), color: .white)

        case "relay":
            addShadowDisc(to: parent, rx: 1.5, rz: 1.15)
            addBox(to: parent, pos: (0, 0.12, 0), size: (2.6, 0.14, 1.9), color: bluePcb, name: tag)
            addBox(to: parent, pos: (-0.2, 0.85, 0), size: (1.8, 1.35, 1.4), color: UIColor(red: 0.16, green: 0.45, blue: 0.85, alpha: 1), name: tag)
            addBox(to: parent, pos: (-0.2, 0.85, 0.72), size: (0.9, 0.45, 0.15), color: greenPcb)
            addCyl(to: parent, pos: (0.85, 0.25, 0.5), r: 0.12, h: 0.1, color: .systemRed)

        case "oled":
            addShadowDisc(to: parent, rx: 1.45, rz: 1.45)
            addBox(to: parent, pos: (0, 0.14, 0), size: (2.7, 0.16, 2.7), color: bluePcb, name: tag)
            addTexturedTopBox(to: parent, pos: (0, 0.26, 0.08), size: (2.35, 0.12, 1.38), baseColor: .black, topImage: oledScreenImage(), name: tag)

        case "dht11":
            addShadowDisc(to: parent, rx: 0.9, rz: 0.95)
            addBox(to: parent, pos: (0, 0.10, 0), size: (1.6, 0.12, 1.8), color: darkPcb, name: tag)
            addBox(to: parent, pos: (0, 0.56, 0.1), size: (1.25, 0.82, 1.45), color: UIColor(red: 0.22, green: 0.62, blue: 0.88, alpha: 1), name: tag)
            for i in -2...2 {
                addBox(to: parent, pos: (0, 0.98, Float(i) * 0.22), size: (0.95, 0.04, 0.08), color: darkPcb)
            }

        case "pir":
            addShadowDisc(to: parent, rx: 1.65, rz: 1.25)
            addBox(to: parent, pos: (0, 0.14, 0), size: (3.2, 0.16, 2.4), color: greenPcb, name: tag)
            let sphere = SCNSphere(radius: 1.02)
            let sm = SCNMaterial(); sm.diffuse.contents = UIColor(white: 0.96, alpha: 0.88)
            sphere.materials = [sm]
            let sn = SCNNode(geometry: sphere)
            sn.name = tag
            sn.position = SCNVector3(0, 0.30, 0)
            sn.scale = SCNVector3(1.1, 0.72, 1.0)
            parent.addChildNode(sn)

        case "mq2":
            addShadowDisc(to: parent, rx: 1.45, rz: 1.1)
            addBox(to: parent, pos: (0, 0.14, 0), size: (2.8, 0.16, 2.0), color: bluePcb, name: tag)
            addCyl(to: parent, pos: (0.25, 0.72, 0), r: 0.85, h: 1.0, color: UIColor(white: 0.72, alpha: 1), metalness: 0.7, roughness: 0.4, name: tag)
            addCyl(to: parent, pos: (-0.85, 0.30, 0.4), r: 0.24, h: 0.22, color: .systemBlue)

        case "rc522":
            addShadowDisc(to: parent, rx: 2.05, rz: 3.0)
            addBox(to: parent, pos: (0, 0.12, 0), size: (3.9, 0.15, 5.8), color: bluePcb, name: tag)
            addBox(to: parent, pos: (0, 0.22, -0.55), size: (2.5, 0.04, 2.9), color: UIColor(red: 0.85, green: 0.70, blue: 0.30, alpha: 1), metalness: 0.65)
            addBox(to: parent, pos: (0, 0.26, 1.5), size: (0.65, 0.14, 0.65), color: darkPcb)
            addBox(to: parent, pos: (1.5, 0.48, 0.2), size: (2.4, 0.05, 1.55), color: .white)

        case "keypad4x4":
            addShadowDisc(to: parent, rx: 1.85, rz: 1.95)
            addTexturedTopBox(to: parent, pos: (0, 0.14, 0), size: (3.5, 0.12, 3.8), baseColor: darkPcb, topImage: keypadFaceImage(), name: tag)

        case "buzzer":
            addShadowDisc(to: parent, rx: 0.7, rz: 0.7)
            addCyl(to: parent, pos: (0, 0.48, 0), r: 0.62, h: 0.88, color: UIColor(white: 0.12, alpha: 1), roughness: 0.35, name: tag)
            addCyl(to: parent, pos: (0, 0.93, 0), r: 0.16, h: 0.04, color: UIColor(white: 0.78, alpha: 1), metalness: 0.8)

        case "ir-obstacle":
            addShadowDisc(to: parent, rx: 1.6, rz: 0.8)
            addBox(to: parent, pos: (0, 0.14, 0), size: (3.1, 0.15, 1.4), color: bluePcb, name: tag)
            addCyl(to: parent, pos: (-1.65, 0.25, -0.25), r: 0.18, h: 0.55, color: .darkGray, euler: (0, 0, .pi / 2))
            addCyl(to: parent, pos: (-1.65, 0.25, 0.25), r: 0.18, h: 0.55, color: UIColor(white: 0.92, alpha: 0.7), euler: (0, 0, .pi / 2))
            addBox(to: parent, pos: (0.1, 0.34, 0), size: (0.55, 0.32, 0.55), color: .systemBlue)

        case "ldr":
            addShadowDisc(to: parent, rx: 1.35, rz: 0.75)
            addBox(to: parent, pos: (0, 0.14, 0), size: (2.6, 0.15, 1.35), color: bluePcb, name: tag)
            addCyl(to: parent, pos: (-1.2, 0.34, 0), r: 0.32, h: 0.12, color: UIColor(red: 0.78, green: 0.30, blue: 0.16, alpha: 1), euler: (0, 0, .pi / 2))

        case "breadboard":
            addShadowDisc(to: parent, rx: 2.9, rz: 1.55)
            addTexturedTopBox(to: parent, pos: (0, 0.24, 0), size: (5.6, 0.36, 2.9), baseColor: UIColor(red: 0.94, green: 0.92, blue: 0.86, alpha: 1), topImage: breadboardFaceImage(), name: tag)

        case "multimeter":
            addShadowDisc(to: parent, rx: 1.3, rz: 2.2)
            addBox(to: parent, pos: (0, 0.40, 0), size: (2.3, 0.75, 4.1), color: UIColor(red: 0.93, green: 0.70, blue: 0.16, alpha: 1), name: tag)
            addBox(to: parent, pos: (0, 0.79, -1.05), size: (1.6, 0.08, 0.92), color: UIColor(red: 0.56, green: 0.65, blue: 0.52, alpha: 1))
            addCyl(to: parent, pos: (0, 0.82, 0.3), r: 0.58, h: 0.20, color: darkPcb)

        case "usb-cable":
            addShadowDisc(to: parent, rx: 1.8, rz: 1.2)
            let plug = UIColor(white: 0.15, alpha: 1)
            addBox(to: parent, pos: (-1.45, 0.24, 0), size: (1.1, 0.34, 0.68), color: plug, name: tag)
            addBox(to: parent, pos: (1.45, 0.20, 0), size: (0.75, 0.26, 0.50), color: plug, name: tag)
            addCyl(to: parent, pos: (0, 0.18, 0), r: 0.09, h: 2.2, color: .systemBlue, euler: (0, 0, .pi / 2), name: tag)

        case "jumpers":
            addShadowDisc(to: parent, rx: 1.9, rz: 1.0)
            let cols: [UIColor] = [.systemRed, .systemOrange, .systemYellow, .systemGreen, .systemBlue, .systemPurple]
            for (i, col) in cols.enumerated() {
                let z = -0.75 + Float(i) * 0.30
                addBox(to: parent, pos: (-1.35, 0.18, z), size: (0.45, 0.16, 0.16), color: .black, name: tag)
                addBox(to: parent, pos: (1.35, 0.18, z), size: (0.45, 0.16, 0.16), color: .black, name: tag)
                addCyl(to: parent, pos: (0, 0.18, z), r: 0.045, h: 2.3, color: col, euler: (0, 0, .pi / 2), name: tag)
            }

        case "basic-kit":
            addShadowDisc(to: parent, rx: 1.7, rz: 1.2)
            // Resistor, red LED, green LED, tactile push-button
            addBox(to: parent, pos: (-0.8, 0.24, -0.4), size: (0.8, 0.28, 0.28), color: UIColor(red: 0.85, green: 0.78, blue: 0.62, alpha: 1), name: tag)
            addCyl(to: parent, pos: (0.3, 0.32, -0.4), r: 0.22, h: 0.45, color: .systemRed, name: tag)
            addCyl(to: parent, pos: (0.95, 0.32, -0.4), r: 0.22, h: 0.45, color: .systemGreen, name: tag)
            addBox(to: parent, pos: (0, 0.20, 0.45), size: (0.65, 0.24, 0.65), color: darkPcb, name: tag)
            addCyl(to: parent, pos: (0, 0.36, 0.45), r: 0.18, h: 0.14, color: .systemYellow)

        case "storage-box":
            addShadowDisc(to: parent, rx: 2.3, rz: 1.7)
            let plastic = UIColor(white: 0.90, alpha: 0.55)
            addBox(to: parent, pos: (0, 0.48, 0), size: (4.2, 0.85, 3.0), color: plastic, name: tag)
            addBox(to: parent, pos: (0, 0.94, 0), size: (4.35, 0.14, 3.15), color: UIColor(red: 0.20, green: 0.52, blue: 0.92, alpha: 0.75), name: tag)

        default:
            addShadowDisc(to: parent, rx: 1.2, rz: 0.85)
            addBox(to: parent, pos: (0, 0.18, 0), size: (2.2, 0.22, 1.5), color: bluePcb, name: tag)
        }

        // Interactive pickable pin spheres on placed bench modules
        if let instId = instanceId, !pins.isEmpty {
            let count = pins.count
            for (idx, pin) in pins.enumerated() {
                let z = (Float(idx) - Float(count - 1) * 0.5) * 0.254
                let sphere = SCNSphere(radius: 0.085)
                let mat = SCNMaterial()
                let isPwr = pin.role.hasPrefix("power")
                mat.diffuse.contents = isPwr ? UIColor.systemOrange : (pin.role == "ground" ? UIColor.lightGray : gold)
                sphere.materials = [mat]
                let n = SCNNode(geometry: sphere)
                n.name = "partpin:\(instId):\(pin.id)"
                n.position = SCNVector3(1.15, 0.44, z)
                parent.addChildNode(n)
            }
        }
    }
}
