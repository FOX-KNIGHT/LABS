package org.gdgociter.aurix.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.gdgociter.aurix.data.CommandSearchItem
import org.gdgociter.aurix.ui.theme.AurixBadge
import org.gdgociter.aurix.ui.theme.AurixCard
import org.gdgociter.aurix.ui.theme.BadgeTone
import org.gdgociter.aurix.ui.theme.LocalAurixColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CommandSearchSheet(
    items: List<CommandSearchItem>,
    onDismiss: () -> Unit,
    onSelect: (CommandSearchItem) -> Unit,
) {
    val c = LocalAurixColors.current
    var query by remember { mutableStateOf("") }
    val filtered = remember(query, items) {
        val q = query.trim().lowercase()
        if (q.isEmpty()) items.take(14)
        else items.filter {
            it.title.lowercase().contains(q) || it.subtitle.lowercase().contains(q) || it.group.lowercase().contains(q)
        }.take(20)
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = c.paper2,
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 24.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                Text("Quick Jump Search", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = c.fg, modifier = Modifier.weight(1f))
                IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, contentDescription = "Close", tint = c.muted) }
            }
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                placeholder = { Text("Part (OLED), GPIO21, SIH'27, resistor, USB...") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.height(10.dp))
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth().height(360.dp),
            ) {
                items(filtered, key = { it.id }) { item ->
                    AurixCard(modifier = Modifier.clickable { onSelect(item) }) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                            Column(Modifier.weight(1f)) {
                                Text(item.title, fontWeight = FontWeight.SemiBold, color = c.fg)
                                Text(item.subtitle, fontSize = 12.sp, color = c.muted, maxLines = 1)
                            }
                            AurixBadge(item.group, BadgeTone.BLUE)
                        }
                    }
                }
            }
        }
    }
}

