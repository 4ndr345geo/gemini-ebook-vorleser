package de.folio.ebookleser.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import de.folio.ebookleser.model.ReaderFontFamily
import de.folio.ebookleser.model.ReaderTheme

data class FolioPalette(
    val background: Color,
    val surface: Color,
    val surfaceMuted: Color,
    val ink: Color,
    val muted: Color,
    val border: Color,
    val accent: Color = Color(0xFF9A3412),
    val onAccent: Color = Color(0xFFFBF9F5),
)

fun paletteForTheme(theme: ReaderTheme): FolioPalette {
    return when (theme) {
        ReaderTheme.BUETTEN -> FolioPalette(
            background = Color(0xFFFBF9F5),
            surface = Color(0xFFF3EFE7),
            surfaceMuted = Color(0xFFEDE7DA),
            ink = Color(0xFF1C1917),
            muted = Color(0xFF57534E),
            border = Color(0xFFE5DEC9),
        )
        ReaderTheme.ALABASTER -> FolioPalette(
            background = Color(0xFFFFFFFF),
            surface = Color(0xFFF7F7F7),
            surfaceMuted = Color(0xFFEFEFEF),
            ink = Color(0xFF0A0A0A),
            muted = Color(0xFF666666),
            border = Color(0xFFE5E5E5),
        )
        ReaderTheme.NACHT -> FolioPalette(
            background = Color(0xFF141413),
            surface = Color(0xFF1C1B19),
            surfaceMuted = Color(0xFF252320),
            ink = Color(0xFFE7E2D8),
            muted = Color(0xFFA8A29E),
            border = Color(0xFF2E2B27),
        )
    }
}

fun ReaderFontFamily.toComposeFontFamily(): FontFamily {
    return when (this) {
        ReaderFontFamily.SERIF -> FontFamily.Serif
        ReaderFontFamily.SANS -> FontFamily.SansSerif
        ReaderFontFamily.MONO -> FontFamily.Monospace
    }
}

@Composable
fun FolioAppTheme(content: @Composable () -> Unit) {
    val colorScheme = lightColorScheme(
        primary = Color(0xFF9A3412),
        onPrimary = Color(0xFFFBF9F5),
        background = Color(0xFFFBF9F5),
        onBackground = Color(0xFF1C1917),
        surface = Color(0xFFFBF9F5),
        onSurface = Color(0xFF1C1917),
        surfaceVariant = Color(0xFFF3EFE7),
        onSurfaceVariant = Color(0xFF57534E),
        outline = Color(0xFFE5DEC9),
    )
    MaterialTheme(
        colorScheme = colorScheme,
        content = content,
    )
}
