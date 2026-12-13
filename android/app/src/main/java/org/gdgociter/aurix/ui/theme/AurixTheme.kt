package org.gdgociter.aurix.ui.theme

import android.content.Context
import android.content.Intent
import android.view.HapticFeedbackConstants
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import java.io.File

data class AurixPalette(
    val dark: Boolean,
    val paper: Color,
    val paper2: Color,
    val paper3: Color,
    val fg: Color,
    val soft: Color,
    val muted: Color,
    val line: Color,
    val lineStrong: Color,
    val accent: Color,
    val accentInk: Color,
    val blue: Color,
    val blueText: Color,
    val red: Color,
    val redText: Color,
    val yellow: Color,
    val yellowText: Color,
    val green: Color,
    val greenText: Color,
    val purple: Color,
    val purpleText: Color,
)

val DarkObsidianPalette = AurixPalette(
    dark = true,
    paper = Color(0xFF0B0E14),
    paper2 = Color(0xFF131823),
    paper3 = Color(0xFF1B2231),
    fg = Color(0xFFF2F5FA),
    soft = Color(0xFFC8D1E0),
    muted = Color(0xFF8C99AE),
    line = Color(0xFF263042),
    lineStrong = Color(0xFF3E4C64),
    accent = Color(0xFF2F6FE8),
    accentInk = Color(0xFFFAFCFF),
    blue = Color(0xFF2F6FE8),
    blueText = Color(0xFF79AEFF),
    red = Color(0xFFDA3E38),
    redText = Color(0xFFF8877E),
    yellow = Color(0xFFE5B526),
    yellowText = Color(0xFFF0CB57),
    green = Color(0xFF2FA866),
    greenText = Color(0xFF63D998),
    purple = Color(0xFF9159DF),
    purpleText = Color(0xFFC29BFF),
)

val LightPrecisionPalette = AurixPalette(
    dark = false,
    paper = Color(0xFFF5F7FA),
    paper2 = Color(0xFFECEFF4),
    paper3 = Color(0xFFE2E7EF),
    fg = Color(0xFF131924),
    soft = Color(0xFF344054),
    muted = Color(0xFF606E85),
    line = Color(0xFFD2DAE6),
    lineStrong = Color(0xFF98A6BD),
    accent = Color(0xFF2563EB),
    accentInk = Color(0xFFFFFFFF),
    blue = Color(0xFF2563EB),
    blueText = Color(0xFF1D4ED8),
    red = Color(0xFFD93025),
    redText = Color(0xFFB3261E),
    yellow = Color(0xFFE0A800),
    yellowText = Color(0xFF8F6500),
    green = Color(0xFF1E8E3E),
    greenText = Color(0xFF137333),
    purple = Color(0xFF7C3AED),
    purpleText = Color(0xFF6D28D9),
)

val LocalAurixColors = staticCompositionLocalOf { DarkObsidianPalette }

@Composable
fun AurixTheme(darkTheme: Boolean, content: @Composable () -> Unit) {
    val palette = if (darkTheme) DarkObsidianPalette else LightPrecisionPalette
    val scheme = if (darkTheme) {
        darkColorScheme(
            primary = palette.accent,
            onPrimary = palette.accentInk,
            background = palette.paper,
            onBackground = palette.fg,
            surface = palette.paper2,
            onSurface = palette.fg,
            surfaceVariant = palette.paper3,
            outline = palette.line,
            error = palette.red,
        )
    } else {
        lightColorScheme(
            primary = palette.accent,
            onPrimary = palette.accentInk,
            background = palette.paper,
            onBackground = palette.fg,
            surface = palette.paper2,
            onSurface = palette.fg,
            surfaceVariant = palette.paper3,
            outline = palette.line,
            error = palette.red,
        )
    }

    val typography = Typography(
        headlineMedium = TextStyle(fontWeight = FontWeight.Bold, fontSize = 26.sp, letterSpacing = (-0.5).sp),
        titleLarge = TextStyle(fontWeight = FontWeight.Bold, fontSize = 20.sp),
        titleMedium = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 16.sp),
        bodyLarge = TextStyle(fontSize = 15.sp, lineHeight = 22.sp),
        bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
        labelMedium = TextStyle(fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Medium, fontSize = 12.sp),
    )

    CompositionLocalProvider(LocalAurixColors provides palette) {
        MaterialTheme(colorScheme = scheme, typography = typography, content = content)
    }
}

@Composable
fun AurixWordmark(modifier: Modifier = Modifier) {
    val c = LocalAurixColors.current
    Row(verticalAlignment = Alignment.CenterVertically, modifier = modifier) {
        Text("AURIX", fontWeight = FontWeight.ExtraBold, fontSize = 19.sp, letterSpacing = (-0.6).sp, color = c.fg)
        Spacer(Modifier.width(7.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.CenterVertically) {
            listOf(c.blue, c.red, c.yellow, c.green).forEach { barColor ->
                Box(Modifier.width(4.dp).height(11.dp).background(barColor))
            }
        }
    }
}

@Composable
fun CadGridBackground(modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    val c = LocalAurixColors.current
    Box(modifier = modifier.fillMaxSize().background(c.paper)) {
        Canvas(Modifier.fillMaxSize()) {
            val step = 28.dp.toPx()
            val dotColor = c.line.copy(alpha = 0.45f)
            var x = 0f
            while (x < size.width) {
                var y = 0f
                while (y < size.height) {
                    drawCircle(dotColor, radius = 1.2f, center = Offset(x, y))
                    y += step
                }
                x += step
            }
        }
        content()
    }
}

@Composable
fun AurixCard(
    modifier: Modifier = Modifier,
    accentBar: Color? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    val c = LocalAurixColors.current
    val shape = RoundedCornerShape(12.dp)
    Surface(
        color = c.paper2,
        shape = shape,
        modifier = modifier
            .fillMaxWidth()
            .border(1.dp, c.line, shape),
    ) {
        Column {
            if (accentBar != null) {
                Box(Modifier.fillMaxWidth().height(3.dp).background(accentBar))
            }
            Column(modifier = Modifier.padding(14.dp), content = content)
        }
    }
}

enum class BadgeTone { NEUTRAL, BLUE, GREEN, YELLOW, RED, PURPLE }

@Composable
fun AurixBadge(text: String, tone: BadgeTone = BadgeTone.NEUTRAL, modifier: Modifier = Modifier) {
    val c = LocalAurixColors.current
    val (bg, fg, border) = when (tone) {
        BadgeTone.NEUTRAL -> Triple(c.paper3, c.soft, c.line)
        BadgeTone.BLUE -> Triple(c.blue.copy(alpha = 0.16f), c.blueText, c.blue.copy(alpha = 0.45f))
        BadgeTone.GREEN -> Triple(c.green.copy(alpha = 0.16f), c.greenText, c.green.copy(alpha = 0.45f))
        BadgeTone.YELLOW -> Triple(c.yellow.copy(alpha = 0.16f), c.yellowText, c.yellow.copy(alpha = 0.45f))
        BadgeTone.RED -> Triple(c.red.copy(alpha = 0.16f), c.redText, c.red.copy(alpha = 0.45f))
        BadgeTone.PURPLE -> Triple(c.purple.copy(alpha = 0.16f), c.purpleText, c.purple.copy(alpha = 0.45f))
    }
    Text(
        text = text,
        color = fg,
        fontSize = 11.sp,
        fontWeight = FontWeight.SemiBold,
        modifier = modifier
            .clip(RoundedCornerShape(6.dp))
            .background(bg)
            .border(1.dp, border, RoundedCornerShape(6.dp))
            .padding(horizontal = 8.dp, vertical = 3.dp),
    )
}

@Composable
fun SectionHeading(title: String, subtitle: String? = null) {
    val c = LocalAurixColors.current
    Column(modifier = Modifier.padding(top = 6.dp, bottom = 4.dp)) {
        Text(title, style = MaterialTheme.typography.titleLarge, color = c.fg)
        if (!subtitle.isNullOrBlank()) {
            Spacer(Modifier.height(2.dp))
            Text(subtitle, style = MaterialTheme.typography.bodyMedium, color = c.muted)
        }
    }
}

@Composable
fun rememberHaptic(): () -> Unit {
    val view = LocalView.current
    return { view.performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }
}

fun shareTextFile(context: Context, filename: String, content: String, mimeType: String = "text/plain") {
    runCatching {
        val dir = File(context.cacheDir, "exports").apply { mkdirs() }
        val file = File(dir, filename).apply { writeText(content) }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_TEXT, content)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Share $filename"))
    }.onFailure {
        val fallback = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, content)
        }
        context.startActivity(Intent.createChooser(fallback, "Share $filename"))
    }
}

fun shareBitmapPng(context: Context, filename: String, bitmap: android.graphics.Bitmap) {
    runCatching {
        val dir = File(context.cacheDir, "exports").apply { mkdirs() }
        val file = File(dir, filename)
        file.outputStream().use { out ->
            bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out)
        }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Share $filename"))
    }
}

