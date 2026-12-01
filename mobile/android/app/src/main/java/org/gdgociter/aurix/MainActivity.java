package org.gdgociter.aurix;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        final int obsidian = Color.parseColor("#0B0E14");
        View decor = getWindow().getDecorView();
        decor.setBackgroundColor(obsidian);

        WindowInsetsControllerCompat insets = WindowCompat.getInsetsController(getWindow(), decor);
        if (insets != null) {
            insets.setAppearanceLightStatusBars(false);
            insets.setAppearanceLightNavigationBars(false);
        }

        if (getBridge() != null) {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.setBackgroundColor(obsidian);
            }
        }
    }
}
