package dev.kridleapps.brio;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BrioMediaPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
