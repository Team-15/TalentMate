package com.talentmate.app;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle state) {
        registerPlugin(CalendarExportPlugin.class);
        super.onCreate(state);
    }
}
