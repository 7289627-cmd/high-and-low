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
 * Answers one thing: quiet = true when the player is under 13, or when their age is not settled in such a place.
 * The game then loads no ads and sends no play statistics. The age itself never leaves this class and is not stored.
 * Everywhere else nobody is asked anything.
 */
@CapacitorPlugin(name = "AgeSignals")
public class AgeSignalsPlugin extends Plugin {

    private static final int FIRST_AGE = 13;

    @PluginMethod
    public void check(PluginCall call) {
        try {
            AgeSignalsManager manager = AgeSignalsManagerFactory.create(getContext().getApplicationContext());
            manager.getApplicableAgeFeatures(ApplicableAgeFeaturesRequest.builder().build())
                .addOnSuccessListener(result -> {
                    if (result.features() != null && result.features().contains(ApplicableAgeFeature.MANDATORY_SHARING)) askAccess(manager, call);
                    else answer(call, false);
                })
                .addOnFailureListener(e -> answer(call, false)); // no Play Store or no answer: nothing says that a rule applies here
        } catch (RuntimeException e) {
            answer(call, false);
        }
    }

    private void askAccess(AgeSignalsManager manager, PluginCall call) {
        try {
            manager.requestAgeSignalsAccess(AgeSignalsAccessRequest.builder().setActivity(getActivity()).build())
                .addOnSuccessListener(access -> {
                    Integer status = access.ageSignalsStatus();
                    if (status != null && status == AgeSignalsStatus.SHARED) askAge(manager, call);
                    else answer(call, true);
                })
                .addOnFailureListener(e -> answer(call, true));
        } catch (RuntimeException e) {
            answer(call, true);
        }
    }

    private void askAge(AgeSignalsManager manager, PluginCall call) {
        try {
            manager.checkAgeSignals(AgeSignalsRequest.builder().build())
                .addOnSuccessListener(age -> {
                    Integer upper = age.ageUpper();
                    answer(call, upper != null && upper < FIRST_AGE);
                })
                .addOnFailureListener(e -> answer(call, true));
        } catch (RuntimeException e) {
            answer(call, true);
        }
    }

    private void answer(PluginCall call, boolean quiet) {
        JSObject out = new JSObject();
        out.put("quiet", quiet);
        call.resolve(out);
    }
}
