package org.gdgociter.aurix.ui.three

import android.annotation.SuppressLint
import android.content.Context
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.opengl.Matrix
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import org.gdgociter.aurix.domain.SystemBenchEngine
import org.gdgociter.aurix.domain.SystemPartInstance
import org.gdgociter.aurix.domain.SystemResult
import org.gdgociter.aurix.domain.WiringSeverity
import org.gdgociter.aurix.model.PartHotspot
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

data class GlBoxPart(
    val cx: Float,
    val cy: Float,
    val cz: Float,
    val sx: Float,
    val sy: Float,
    val sz: Float,
    val r: Float,
    val g: Float,
    val b: Float,
)

data class ProjectedMarker(
    val id: String,
    val label: String,
    val normX: Float,
    val normY: Float,
    val warn: Boolean,
)

object HardwareGeometryBuilder {
    fun esp32Boxes(activeGpios: Set<String> = emptySet(), errorGpios: Set<String> = emptySet()): List<GlBoxPart> {
        val list = mutableListOf(
            // Dark matte DevKit PCB
            GlBoxPart(0f, 0f, 0f, 2.8f, 0.16f, 5.1f, 0.11f, 0.14f, 0.18f),
            // Aluminum RF shield cap
            GlBoxPart(0f, 0.25f, -0.95f, 1.8f, 0.34f, 1.85f, 0.72f, 0.75f, 0.80f),
            // Ceramic/copper antenna zone
            GlBoxPart(0f, 0.09f, -2.2f, 1.7f, 0.04f, 0.55f, 0.85f, 0.65f, 0.28f),
            // Micro-USB port
            GlBoxPart(0f, 0.20f, 2.52f, 0.78f, 0.26f, 0.56f, 0.76f, 0.79f, 0.83f),
            // CP2102 UART chip
            GlBoxPart(0f, 0.14f, 1.15f, 0.52f, 0.12f, 0.52f, 0.08f, 0.09f, 0.11f),
            // EN & BOOT switches
            GlBoxPart(-0.68f, 0.16f, 2.15f, 0.32f, 0.16f, 0.24f, 0.82f, 0.78f, 0.65f),
            GlBoxPart(0.68f, 0.16f, 2.15f, 0.32f, 0.16f, 0.24f, 0.82f, 0.78f, 0.65f),
            // Blue on-board LED
            GlBoxPart(-0.55f, 0.12f, 0.55f, 0.16f, 0.08f, 0.16f, 0.20f, 0.55f, 0.98f),
        )
        // Left & Right header rails (15 pins per side)
        val leftRefs = listOf("EN", "GPIO36", "GPIO39", "GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO12", "GPIO13", "GND", "VIN")
        val rightRefs = listOf("GPIO23", "GPIO22", "GPIO1", "GPIO3", "GPIO21", "GPIO19", "GPIO18", "GPIO5", "GPIO17", "GPIO16", "GPIO4", "GPIO2", "GPIO15", "GND", "3V3")
        for (i in 0 until 15) {
            val z = -1.55f + i * 0.254f
            val lRef = leftRefs[i]
            val rRef = rightRefs[i]
            val lColor = when {
                lRef in errorGpios -> Triple(0.95f, 0.25f, 0.25f)
                lRef in activeGpios -> Triple(0.25f, 0.65f, 0.98f)
                else -> Triple(0.88f, 0.71f, 0.24f)
            }
            val rColor = when {
                rRef in errorGpios -> Triple(0.95f, 0.25f, 0.25f)
                rRef in activeGpios -> Triple(0.25f, 0.65f, 0.98f)
                else -> Triple(0.88f, 0.71f, 0.24f)
            }
            list += GlBoxPart(-1.27f, 0.22f, z, 0.11f, 0.44f, 0.11f, lColor.first, lColor.second, lColor.third)
            list += GlBoxPart(1.27f, 0.22f, z, 0.11f, 0.44f, 0.11f, rColor.first, rColor.second, rColor.third)
        }
        return list
    }

    fun esp32PinAnchor(ref: String): FloatArray {
        val leftRefs = listOf("EN", "GPIO36", "GPIO39", "GPIO34", "GPIO35", "GPIO32", "GPIO33", "GPIO25", "GPIO26", "GPIO27", "GPIO14", "GPIO12", "GPIO13", "GND", "VIN")
        val rightRefs = listOf("GPIO23", "GPIO22", "GPIO1", "GPIO3", "GPIO21", "GPIO19", "GPIO18", "GPIO5", "GPIO17", "GPIO16", "GPIO4", "GPIO2", "GPIO15", "GND", "3V3")
        val li = leftRefs.indexOf(ref)
        if (li >= 0) return floatArrayOf(-1.27f, 0.44f, -1.55f + li * 0.254f)
        val ri = rightRefs.indexOf(ref)
        if (ri >= 0) return floatArrayOf(1.27f, 0.44f, -1.55f + ri * 0.254f)
        return floatArrayOf(0f, 0.44f, 0f)
    }

    fun partBoxes(partId: String): List<GlBoxPart> = when (partId) {
        "esp32" -> esp32Boxes()
        "hcsr04" -> listOf(
            GlBoxPart(0f, 0.65f, 0f, 4.4f, 2.0f, 0.2f, 0.12f, 0.44f, 0.78f),
            GlBoxPart(-1.15f, 0.9f, 0.55f, 1.45f, 1.45f, 1.15f, 0.78f, 0.81f, 0.85f),
            GlBoxPart(1.15f, 0.9f, 0.55f, 1.45f, 1.45f, 1.15f, 0.78f, 0.81f, 0.85f),
            GlBoxPart(0f, 0.12f, 0.35f, 1.2f, 0.25f, 0.4f, 0.86f, 0.70f, 0.25f),
        )
        "oled" -> listOf(
            GlBoxPart(0f, 0f, 0f, 2.7f, 0.16f, 2.8f, 0.12f, 0.38f, 0.76f),
            GlBoxPart(0f, 0.14f, 0.1f, 2.5f, 0.14f, 1.6f, 0.05f, 0.07f, 0.10f),
            GlBoxPart(0f, 0.22f, -0.35f, 2.2f, 0.03f, 0.26f, 0.96f, 0.76f, 0.18f),
            GlBoxPart(0f, 0.22f, 0.15f, 2.2f, 0.03f, 0.65f, 0.25f, 0.68f, 0.98f),
        )
        "sg90" -> listOf(
            GlBoxPart(0f, 0.95f, 0f, 2.3f, 2.2f, 1.25f, 0.16f, 0.52f, 0.92f),
            GlBoxPart(-0.45f, 2.2f, 0f, 0.95f, 0.45f, 0.95f, 0.20f, 0.58f, 0.95f),
            GlBoxPart(-0.45f, 2.52f, 0f, 2.6f, 0.18f, 0.45f, 0.93f, 0.95f, 0.97f),
        )
        "rc522" -> listOf(
            GlBoxPart(0f, 0f, 0f, 4.0f, 0.16f, 6.0f, 0.11f, 0.41f, 0.74f),
            GlBoxPart(0f, 0.12f, -0.9f, 3.1f, 0.06f, 3.1f, 0.82f, 0.62f, 0.24f),
            GlBoxPart(0f, 0.16f, 1.5f, 1.1f, 0.14f, 1.1f, 0.09f, 0.10f, 0.13f),
        )
        "mq2" -> listOf(
            GlBoxPart(0f, 0f, 0f, 3.2f, 0.16f, 2.0f, 0.11f, 0.41f, 0.74f),
            GlBoxPart(-0.4f, 0.65f, 0f, 1.65f, 1.25f, 1.65f, 0.72f, 0.75f, 0.79f),
            GlBoxPart(0.9f, 0.25f, 0f, 0.55f, 0.45f, 0.55f, 0.20f, 0.48f, 0.92f),
        )
        "relay" -> listOf(
            GlBoxPart(0f, 0f, 0f, 4.3f, 0.16f, 2.6f, 0.15f, 0.45f, 0.22f),
            GlBoxPart(-0.55f, 0.82f, 0f, 1.9f, 1.5f, 1.5f, 0.14f, 0.52f, 0.90f),
            GlBoxPart(1.35f, 0.45f, 0f, 1.1f, 0.85f, 1.9f, 0.12f, 0.62f, 0.30f),
        )
        "dht11" -> listOf(
            GlBoxPart(0f, 0f, 0f, 1.4f, 0.15f, 3.0f, 0.11f, 0.41f, 0.74f),
            GlBoxPart(0f, 0.72f, -0.2f, 1.25f, 1.3f, 1.55f, 0.18f, 0.56f, 0.92f),
        )
        "pir" -> listOf(
            GlBoxPart(0f, 0f, 0f, 3.2f, 0.16f, 2.4f, 0.13f, 0.48f, 0.24f),
            GlBoxPart(0f, 0.75f, 0f, 2.2f, 1.35f, 2.2f, 0.94f, 0.96f, 0.98f),
        )
        "keypad4x4" -> listOf(
            GlBoxPart(0f, 0f, 0f, 6.8f, 0.16f, 7.6f, 0.12f, 0.15f, 0.20f),
            GlBoxPart(0f, 0.18f, 0f, 5.8f, 0.14f, 5.8f, 0.20f, 0.26f, 0.36f),
            GlBoxPart(-1.4f, 0.28f, -1.4f, 1.0f, 0.10f, 1.0f, 0.24f, 0.56f, 0.95f),
            GlBoxPart(1.4f, 0.28f, -1.4f, 1.0f, 0.10f, 1.0f, 0.90f, 0.32f, 0.32f),
        )
        "buzzer" -> listOf(
            GlBoxPart(0f, 0.55f, 0f, 1.35f, 1.05f, 1.35f, 0.12f, 0.14f, 0.17f),
            GlBoxPart(0f, 1.08f, 0f, 0.35f, 0.05f, 0.35f, 0.88f, 0.72f, 0.24f),
        )
        "ir-obstacle" -> listOf(
            GlBoxPart(0f, 0f, 0f, 1.4f, 0.15f, 3.2f, 0.12f, 0.42f, 0.78f),
            GlBoxPart(0.3f, 0.28f, -1.4f, 0.38f, 0.38f, 0.55f, 0.08f, 0.09f, 0.12f),
            GlBoxPart(-0.3f, 0.28f, -1.4f, 0.38f, 0.38f, 0.55f, 0.92f, 0.95f, 0.98f),
            GlBoxPart(0f, 0.32f, 0.2f, 0.65f, 0.50f, 0.65f, 0.15f, 0.52f, 0.94f),
        )
        "ldr" -> listOf(
            GlBoxPart(0f, 0f, 0f, 3.0f, 0.15f, 1.5f, 0.12f, 0.42f, 0.78f),
            GlBoxPart(-1.1f, 0.25f, 0f, 0.55f, 0.35f, 0.55f, 0.78f, 0.32f, 0.22f),
        )
        "breadboard" -> listOf(
            GlBoxPart(0f, 0f, 0f, 16.5f, 0.85f, 5.5f, 0.92f, 0.93f, 0.95f),
            GlBoxPart(0f, 0.44f, -2.1f, 16.0f, 0.04f, 0.14f, 0.88f, 0.24f, 0.24f),
            GlBoxPart(0f, 0.44f, 2.1f, 16.0f, 0.04f, 0.14f, 0.24f, 0.52f, 0.92f),
            GlBoxPart(0f, 0.40f, 0f, 16.5f, 0.12f, 0.35f, 0.78f, 0.80f, 0.84f),
        )
        "multimeter" -> listOf(
            GlBoxPart(0f, 0.7f, 0f, 7.0f, 1.4f, 13.0f, 0.94f, 0.68f, 0.14f),
            GlBoxPart(0f, 1.45f, -3.5f, 5.2f, 0.1f, 3.6f, 0.52f, 0.62f, 0.50f),
            GlBoxPart(0f, 1.55f, 0.8f, 3.2f, 0.35f, 3.2f, 0.14f, 0.17f, 0.22f),
        )
        else -> listOf(
            GlBoxPart(0f, 0.2f, 0f, 3.2f, 0.4f, 2.2f, 0.24f, 0.52f, 0.88f),
            GlBoxPart(0f, 0.5f, 0f, 1.4f, 0.25f, 1.4f, 0.82f, 0.68f, 0.24f),
        )
    }
}

private class AurixGlRenderer(
    private val onMarkersProjected: (List<ProjectedMarker>) -> Unit,
) : GLSurfaceView.Renderer {
    @Volatile var yaw = 34f
    @Volatile var pitch = 36f
    @Volatile var distance = 11.5f
    @Volatile var darkBg = true
    @Volatile var benchParts: List<SystemPartInstance> = emptyList()
    @Volatile var benchResult: SystemResult? = null
    @Volatile var singlePartId: String? = null
    @Volatile var singleHotspots: List<PartHotspot> = emptyList()

    private var program = 0
    private var uMvp = 0
    private var uModel = 0
    private var uColor = 0
    private var aPos = 0
    private var aNormal = 0

    private lateinit var cubeBuffer: FloatBuffer
    private var widthPx = 1
    private var heightPx = 1
    private var animTime = 0f

    private val projMatrix = FloatArray(16)
    private val viewMatrix = FloatArray(16)
    private val modelMatrix = FloatArray(16)
    private val mvpMatrix = FloatArray(16)
    private val vpMatrix = FloatArray(16)

    override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
        GLES20.glEnable(GLES20.GL_DEPTH_TEST)
        val vs = """
            uniform mat4 uMvp;
            uniform mat4 uModel;
            attribute vec3 aPos;
            attribute vec3 aNormal;
            varying vec3 vNormal;
            void main() {
                vNormal = mat3(uModel) * aNormal;
                gl_Position = uMvp * vec4(aPos, 1.0);
            }
        """.trimIndent()
        val fs = """
            precision mediump float;
            uniform vec3 uColor;
            varying vec3 vNormal;
            void main() {
                vec3 light = normalize(vec3(0.45, 0.9, 0.55));
                float diff = max(dot(normalize(vNormal), light), 0.0);
                float rim = 0.25 + diff * 0.75;
                gl_FragColor = vec4(uColor * rim, 1.0);
            }
        """.trimIndent()
        val vShader = compileShader(GLES20.GL_VERTEX_SHADER, vs)
        val fShader = compileShader(GLES20.GL_FRAGMENT_SHADER, fs)
        program = GLES20.glCreateProgram().also {
            GLES20.glAttachShader(it, vShader)
            GLES20.glAttachShader(it, fShader)
            GLES20.glLinkProgram(it)
        }
        aPos = GLES20.glGetAttribLocation(program, "aPos")
        aNormal = GLES20.glGetAttribLocation(program, "aNormal")
        uMvp = GLES20.glGetUniformLocation(program, "uMvp")
        uModel = GLES20.glGetUniformLocation(program, "uModel")
        uColor = GLES20.glGetUniformLocation(program, "uColor")

        val verts = unitCubeNormals()
        cubeBuffer = ByteBuffer.allocateDirect(verts.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply {
            put(verts)
            position(0)
        }
    }

    override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
        widthPx = max(1, width)
        heightPx = max(1, height)
        GLES20.glViewport(0, 0, widthPx, heightPx)
        Matrix.perspectiveM(projMatrix, 0, 44f, widthPx.toFloat() / heightPx.toFloat(), 0.2f, 120f)
    }

    override fun onDrawFrame(gl: GL10?) {
        animTime += 0.025f
        if (darkBg) GLES20.glClearColor(0.043f, 0.055f, 0.078f, 1f)
        else GLES20.glClearColor(0.955f, 0.965f, 0.980f, 1f)
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT or GLES20.GL_DEPTH_BUFFER_BIT)

        val yr = Math.toRadians(yaw.toDouble())
        val pr = Math.toRadians(pitch.coerceIn(10f, 82f).toDouble())
        val camX = (distance * cos(pr) * sin(yr)).toFloat()
        val camY = (distance * sin(pr)).toFloat()
        val camZ = (distance * cos(pr) * cos(yr)).toFloat()
        Matrix.setLookAtM(viewMatrix, 0, camX, camY, camZ, 0f, 0.4f, 0f, 0f, 1f, 0f)
        Matrix.multiplyMM(vpMatrix, 0, projMatrix, 0, viewMatrix, 0)

        GLES20.glUseProgram(program)
        GLES20.glEnableVertexAttribArray(aPos)
        GLES20.glEnableVertexAttribArray(aNormal)
        cubeBuffer.position(0)
        GLES20.glVertexAttribPointer(aPos, 3, GLES20.GL_FLOAT, false, 24, cubeBuffer)
        cubeBuffer.position(3)
        GLES20.glVertexAttribPointer(aNormal, 3, GLES20.GL_FLOAT, false, 24, cubeBuffer)

        // Subtle base plate grid slab
        drawBox(0f, -0.18f, 0f, if (singlePartId != null) 14f else 24f, 0.06f, if (singlePartId != null) 14f else 24f, 0f,
            if (darkBg) 0.09f else 0.87f, if (darkBg) 0.11f else 0.89f, if (darkBg) 0.15f else 0.92f)

        val projected = mutableListOf<ProjectedMarker>()

        val single = singlePartId
        if (single != null) {
            for (box in HardwareGeometryBuilder.partBoxes(single)) {
                drawBox(box.cx, box.cy, box.cz, box.sx, box.sy, box.sz, 0f, box.r, box.g, box.b)
            }
            for (hs in singleHotspots) {
                val px = hs.pos.getOrElse(0) { 0.0 }.toFloat()
                val py = hs.pos.getOrElse(1) { 0.4 }.toFloat()
                val pz = hs.pos.getOrElse(2) { 0.0 }.toFloat()
                projectPoint(px, py, pz)?.let { (nx, ny) ->
                    projected += ProjectedMarker(hs.id, hs.label, nx, ny, hs.tone == "warn")
                }
            }
        } else {
            // Multi-Part System Bench
            val res = benchResult
            val activeGpios = res?.usedGpios?.toSet().orEmpty()
            val errorGpios = res?.findings?.filter { it.severity == WiringSeverity.ERROR }?.mapNotNull { it.esp32Pin }?.toSet().orEmpty()
            for (box in HardwareGeometryBuilder.esp32Boxes(activeGpios, errorGpios)) {
                drawBox(box.cx, box.cy, box.cz, box.sx, box.sy, box.sz, 0f, box.r, box.g, box.b)
            }

            val n = benchParts.size
            val radius = if (n <= 4) 6.5f else 8.2f
            benchParts.forEachIndexed { idx, inst ->
                val angleDeg = -65f + (if (n <= 1) 0f else (idx.toFloat() / max(1, n - 1)) * 130f)
                val rad = Math.toRadians(angleDeg.toDouble())
                val ox = (radius * sin(rad)).toFloat()
                val oz = (-radius * cos(rad) * 0.55f + 1.2f).toFloat()
                val partYaw = (-angleDeg)
                for (box in HardwareGeometryBuilder.partBoxes(inst.partId)) {
                    val rot = rotateY(box.cx, box.cz, partYaw)
                    drawBox(ox + rot.first, box.cy, oz + rot.second, box.sx, box.sy, box.sz, partYaw, box.r, box.g, box.b)
                }
                projectPoint(ox, 1.35f, oz)?.let { (nx, ny) ->
                    val hasErr = res?.partResults?.get(inst.id)?.verdict?.name == "ERRORS"
                    projected += ProjectedMarker(inst.id, inst.label, nx, ny, hasErr)
                }

                // Draw 3D wires from part side to ESP32 pin header
                inst.connections.entries.forEachIndexed { wIdx, (pinId, ref) ->
                    if (ref.isBlank()) return@forEachIndexed
                    val startX = ox + (wIdx - inst.connections.size / 2f) * 0.28f
                    val startZ = oz + 0.5f
                    val target = HardwareGeometryBuilder.esp32PinAnchor(ref)
                    val color = wireColor(ref, ref in errorGpios)
                    drawCurvedWire(startX, 0.35f, startZ, target[0], target[1], target[2], color.first, color.second, color.third, animTime + idx * 0.25f + wIdx * 0.1f)
                }
            }
        }

        GLES20.glDisableVertexAttribArray(aPos)
        GLES20.glDisableVertexAttribArray(aNormal)
        onMarkersProjected(projected)
    }

    private fun wireColor(ref: String, err: Boolean): Triple<Float, Float, Float> = when {
        err -> Triple(0.96f, 0.24f, 0.24f)
        ref == "VIN" -> Triple(0.92f, 0.30f, 0.22f)
        ref == "3V3" -> Triple(0.96f, 0.58f, 0.16f)
        ref == "GND" -> Triple(0.45f, 0.52f, 0.62f)
        ref == "GPIO21" || ref == "GPIO22" -> Triple(0.24f, 0.62f, 0.98f)
        ref == "GPIO18" || ref == "GPIO19" || ref == "GPIO23" || ref == "GPIO5" -> Triple(0.68f, 0.42f, 0.96f)
        else -> Triple(0.24f, 0.80f, 0.48f)
    }

    private fun drawCurvedWire(x0: Float, y0: Float, z0: Float, x1: Float, y1: Float, z1: Float, r: Float, g: Float, b: Float, pulseOffset: Float) {
        val steps = 8
        val midY = max(y0, y1) + 1.15f
        val midX = (x0 + x1) * 0.5f
        val midZ = (z0 + z1) * 0.5f
        var prevX = x0; var prevY = y0; var prevZ = z0
        for (i in 1..steps) {
            val t = i.toFloat() / steps
            val omt = 1f - t
            val cx = omt * omt * x0 + 2 * omt * t * midX + t * t * x1
            val cy = omt * omt * y0 + 2 * omt * t * midY + t * t * y1
            val cz = omt * omt * z0 + 2 * omt * t * midZ + t * t * z1
            val mx = (prevX + cx) * 0.5f
            val my = (prevY + cy) * 0.5f
            val mz = (prevZ + cz) * 0.5f
            val dx = cx - prevX; val dy = cy - prevY; val dz = cz - prevZ
            val len = sqrt(dx * dx + dy * dy + dz * dz).coerceAtLeast(0.05f)
            drawBox(mx, my, mz, 0.055f, 0.055f, len, (Math.toDegrees(kotlin.math.atan2(dx.toDouble(), dz.toDouble()))).toFloat(), r, g, b)
            prevX = cx; prevY = cy; prevZ = cz
        }
        // Moving signal pulse bead along wire
        val pt = (pulseOffset % 1f).let { if (it < 0f) it + 1f else it }
        val omt = 1f - pt
        val bx = omt * omt * x0 + 2 * omt * pt * midX + pt * pt * x1
        val by = omt * omt * y0 + 2 * omt * pt * midY + pt * pt * y1
        val bz = omt * omt * z0 + 2 * omt * pt * midZ + pt * pt * z1
        drawBox(bx, by, bz, 0.13f, 0.13f, 0.13f, 0f, 0.98f, 0.98f, 1.0f)
    }

    private fun drawBox(x: Float, y: Float, z: Float, sx: Float, sy: Float, sz: Float, yawDeg: Float, r: Float, g: Float, b: Float) {
        Matrix.setIdentityM(modelMatrix, 0)
        Matrix.translateM(modelMatrix, 0, x, y, z)
        if (yawDeg != 0f) Matrix.rotateM(modelMatrix, 0, yawDeg, 0f, 1f, 0f)
        Matrix.scaleM(modelMatrix, 0, sx, sy, sz)
        Matrix.multiplyMM(mvpMatrix, 0, vpMatrix, 0, modelMatrix, 0)
        GLES20.glUniformMatrix4fv(uMvp, 1, false, mvpMatrix, 0)
        GLES20.glUniformMatrix4fv(uModel, 1, false, modelMatrix, 0)
        GLES20.glUniform3f(uColor, r, g, b)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, 36)
    }

    private fun projectPoint(x: Float, y: Float, z: Float): Pair<Float, Float>? {
        val inVec = floatArrayOf(x, y, z, 1f)
        val out = FloatArray(4)
        Matrix.multiplyMV(out, 0, vpMatrix, 0, inVec, 0)
        if (out[3] <= 0.1f) return null
        val ndcX = out[0] / out[3]
        val ndcY = out[1] / out[3]
        if (ndcX < -0.95f || ndcX > 0.95f || ndcY < -0.95f || ndcY > 0.95f) return null
        return ((ndcX + 1f) * 0.5f) to ((1f - ndcY) * 0.5f)
    }

    private fun rotateY(x: Float, z: Float, deg: Float): Pair<Float, Float> {
        val r = Math.toRadians(deg.toDouble())
        val c = cos(r).toFloat(); val s = sin(r).toFloat()
        return (x * c + z * s) to (-x * s + z * c)
    }

    private fun compileShader(type: Int, src: String): Int = GLES20.glCreateShader(type).also {
        GLES20.glShaderSource(it, src)
        GLES20.glCompileShader(it)
    }

    private fun unitCubeNormals(): FloatArray {
        val h = 0.5f
        return floatArrayOf(
            // Front (+Z)
            -h,-h, h, 0f,0f,1f,  h,-h, h, 0f,0f,1f,  h, h, h, 0f,0f,1f,
            -h,-h, h, 0f,0f,1f,  h, h, h, 0f,0f,1f, -h, h, h, 0f,0f,1f,
            // Back (-Z)
             h,-h,-h, 0f,0f,-1f, -h,-h,-h, 0f,0f,-1f, -h, h,-h, 0f,0f,-1f,
             h,-h,-h, 0f,0f,-1f, -h, h,-h, 0f,0f,-1f,  h, h,-h, 0f,0f,-1f,
            // Left (-X)
            -h,-h,-h,-1f,0f,0f, -h,-h, h,-1f,0f,0f, -h, h, h,-1f,0f,0f,
            -h,-h,-h,-1f,0f,0f, -h, h, h,-1f,0f,0f, -h, h,-h,-1f,0f,0f,
            // Right (+X)
             h,-h, h, 1f,0f,0f,  h,-h,-h, 1f,0f,0f,  h, h,-h, 1f,0f,0f,
             h,-h, h, 1f,0f,0f,  h, h,-h, 1f,0f,0f,  h, h, h, 1f,0f,0f,
            // Top (+Y)
            -h, h, h, 0f,1f,0f,  h, h, h, 0f,1f,0f,  h, h,-h, 0f,1f,0f,
            -h, h, h, 0f,1f,0f,  h, h,-h, 0f,1f,0f, -h, h,-h, 0f,1f,0f,
            // Bottom (-Y)
            -h,-h,-h, 0f,-1f,0f,  h,-h,-h, 0f,-1f,0f,  h,-h, h, 0f,-1f,0f,
            -h,-h,-h, 0f,-1f,0f,  h,-h, h, 0f,-1f,0f, -h,-h, h, 0f,-1f,0f,
        )
    }
}

@SuppressLint("ClickableViewAccessibility")
@Composable
fun Aurix3DViewport(
    modifier: Modifier = Modifier,
    darkTheme: Boolean,
    singlePartId: String? = null,
    singleHotspots: List<PartHotspot> = emptyList(),
    benchParts: List<SystemPartInstance> = emptyList(),
    benchResult: SystemResult? = null,
    selectedMarkerId: String? = null,
    onSelectMarker: (String) -> Unit = {},
) {
    val context = LocalContext.current
    var markers by remember { mutableStateOf<List<ProjectedMarker>>(emptyList()) }
    val renderer = remember { AurixGlRenderer { projected -> markers = projected } }

    renderer.darkBg = darkTheme
    renderer.singlePartId = singlePartId
    renderer.singleHotspots = singleHotspots
    renderer.benchParts = benchParts
    renderer.benchResult = benchResult

    val glView = remember {
        object : GLSurfaceView(context) {
            private var prevX = 0f
            private var prevY = 0f
            private val scaleDetector = ScaleGestureDetector(
                context,
                object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
                    override fun onScale(detector: ScaleGestureDetector): Boolean {
                        renderer.distance = (renderer.distance / detector.scaleFactor).coerceIn(4.5f, 24f)
                        return true
                    }
                },
            )

            init {
                setEGLContextClientVersion(2)
                setRenderer(renderer)
                renderMode = RENDERMODE_CONTINUOUSLY
                renderer.distance = if (singlePartId != null) 7.5f else 12.2f
            }

            override fun onTouchEvent(event: MotionEvent): Boolean {
                scaleDetector.onTouchEvent(event)
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        prevX = event.x; prevY = event.y
                    }
                    MotionEvent.ACTION_MOVE -> {
                        if (!scaleDetector.isInProgress && event.pointerCount == 1) {
                            renderer.yaw += (event.x - prevX) * 0.35f
                            renderer.pitch = (renderer.pitch + (event.y - prevY) * 0.28f).coerceIn(10f, 82f)
                            prevX = event.x; prevY = event.y
                        }
                    }
                }
                return true
            }
        }
    }

    DisposableEffect(glView) {
        onDispose { glView.onPause() }
    }

    BoxWithConstraints(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .border(1.dp, if (darkTheme) Color(0xFF283244) else Color(0xFFD0D7E2), RoundedCornerShape(14.dp)),
    ) {
        val wPx = constraints.maxWidth
        val hPx = constraints.maxHeight
        AndroidView(factory = { glView }, modifier = Modifier.fillMaxSize())

        markers.forEach { m ->
            val x = (m.normX * wPx).roundToInt()
            val y = (m.normY * hPx).roundToInt()
            val selected = selectedMarkerId == m.id
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .offset { IntOffset(x - 16, y - 16) }
                    .clip(RoundedCornerShape(999.dp))
                    .background(
                        when {
                            m.warn -> Color(0xD9DC2626)
                            selected -> Color(0xEE2563EB)
                            else -> Color(0xCC111827)
                        },
                    )
                    .border(1.dp, Color.White.copy(alpha = 0.35f), RoundedCornerShape(999.dp))
                    .clickable { onSelectMarker(m.id) }
                    .padding(horizontal = 7.dp, vertical = 3.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(7.dp)
                        .clip(CircleShape)
                        .background(Color.White),
                )
                Text(
                    text = " ${m.label}",
                    color = Color.White,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                )
            }
        }

        Text(
            text = "OpenGL 3D • Drag to orbit • Pinch to zoom",
            fontSize = 10.sp,
            color = if (darkTheme) Color(0xFF94A3B8) else Color(0xFF475569),
            modifier = Modifier
                .align(Alignment.BottomStart)
                .padding(10.dp)
                .clip(RoundedCornerShape(6.dp))
                .background(if (darkTheme) Color(0xAA0B0E14) else Color(0xCCF5F7FA))
                .padding(horizontal = 8.dp, vertical = 3.dp),
        )
    }
}

