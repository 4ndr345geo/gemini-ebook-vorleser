package de.folio.ebookleser.ui.components

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.folio.ebookleser.model.Book
import java.io.File
import kotlin.math.abs

private val FALLBACK_PALETTES = listOf(
    Pair(Color(0xFF2C2623), Color(0xFFF5F0E8)),
    Pair(Color(0xFF1E293B), Color(0xFFF8FAFC)),
    Pair(Color(0xFF1B3327), Color(0xFFF2F5F0)),
    Pair(Color(0xFF3B2322), Color(0xFFFBF6F0)),
    Pair(Color(0xFF2E2B26), Color(0xFFF4EFE6)),
)

@Composable
fun BookCoverCard(
    book: Book,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val bitmap: ImageBitmap? = remember(book.coverAsset, book.coverFilePath) {
        runCatching {
            when {
                !book.coverFilePath.isNullOrBlank() && File(book.coverFilePath).exists() -> {
                    BitmapFactory.decodeFile(book.coverFilePath)?.asImageBitmap()
                }
                !book.coverAsset.isNullOrBlank() -> {
                    context.assets.open(book.coverAsset).use { stream ->
                        BitmapFactory.decodeStream(stream)?.asImageBitmap()
                    }
                }
                else -> null
            }
        }.getOrNull()
    }

    val shape = RoundedCornerShape(8.dp)
    Box(
        modifier = modifier
            .aspectRatio(3f / 4f)
            .clip(shape)
            .border(1.dp, Color(0xFFD6CEBE), shape)
    ) {
        if (bitmap != null) {
            Image(
                bitmap = bitmap,
                contentDescription = "Buchcover: ${book.title}",
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        } else {
            val palette = FALLBACK_PALETTES[abs(book.title.hashCode()) % FALLBACK_PALETTES.size]
            Column(
                verticalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier
                    .fillMaxSize()
                    .background(palette.first)
                    .padding(14.dp),
            ) {
                Text(
                    text = book.author.uppercase(),
                    color = palette.second.copy(alpha = 0.72f),
                    fontSize = 10.sp,
                    letterSpacing = 1.2.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = book.title,
                    color = palette.second,
                    fontFamily = FontFamily.Serif,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 16.sp,
                    lineHeight = 20.sp,
                    maxLines = 4,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = book.format.label,
                    color = Color(0xFFD97757),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Medium,
                )
            }
        }
    }
}
