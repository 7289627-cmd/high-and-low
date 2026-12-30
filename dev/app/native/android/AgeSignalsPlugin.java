package com.highandlow.game;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.agesignals.AgeSignalsAccessRequest;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsManagerFactory;
import com.google.android.play.agesignals.AgeSignalsRequest;
import com.google.android.play.agesignals.ApplicableAgeFeaturesRequest;
import com.google.android.play.agesignals.model.AgeSignalsStatus;
import com.google.android.play.agesignals.model.ApplicableAgeFeature;

/**
 * Asks Google Play about the player's age only where a law makes the store pass it on.
 * Answers two things. quiet: in such a place the player is not known to be an adult, so the game loads no ads and sends no play statistics.
 * child: the player is known to be under 13, so the game also gives them a ready-made name. The age itself never leaves this class and is not stored.
 * Everywhere else nobody is asked anything.
 */
@CapacitorPlugin(name = "AgeSignals")
public class AgeSignalsPlugin extends Plugin {

    private static final int TEEN = 13;
    private static final int ADULT = 18;

    @PluginMethod
    public void check(PluginCall call) {
        try {
            AgeSignalsManager manager = AgeSignalsManagerFactory.create(getContext().getApplicationContext());
            manager.getApplicableAgeFeatures(ApplicableAgeFeaturesRequest.builder().build())
                .addOnSuccessListener(result -> {
                    if (result.features() != null && result.features().contains(ApplicableAgeFeature.MANDATORY_SHARING)) askAccess(manager, call);
                    else answer(call, false, false);
                })
                .addOnFailureListener(e -> answer(call, true, false)); // Google Play cannot say whether a rule applies here, so take the careful way
        } catch (RuntimeException e) {
            answer(call, true, false);
        }
    }

    private void askAccess(AgeSignalsManager manager, PluginCall call) {
        try {
            manager.requestAgeSignalsAccess(AgeSignalsAccessRequest.builder().setActivity(getActivity()).build())
                .addOnSuccessListener(access -> {
                    Integer status = access.ageSignalsStatus();
                    if (status != null && status == AgeSignalsStatus.SHARED) askAge(manager, call);
                    else answer(call, true, false);
                })
                .addOnFailureListener(e -> answer(call, true, false));
        } catch (RuntimeException e) {
            answer(call, true, false);
        }
    }

    private void askAge(AgeSignalsManager manager, PluginCall call) {
        try {
            manager.checkAgeSignals(AgeSignalsRequest.builder().build())
                .addOnSuccessListener(age -> {
                    Integer lower = age.ageLower(), upper = age.ageUpper();
                    answer(call, lower == null || lower < ADULT, upper != null && upper < TEEN);
                })
                .addOnFailureListener(e -> answer(call, true, false));
        } catch (RuntimeException e) {
            answer(call, true, false);
        }
    }

    private void answer(PluginCall call, boolean quiet, boolean child) {
        JSObject out = new JSObject();
        out.put("quiet", quiet);
        out.put("child", child);
        call.resolve(out);
    }
}
