# Keep Android bridge models & OkHttp classes intact
-keepattributes Signature, InnerClasses, EnclosingMethod
-keep class com.goodgift.agentbridge.model.** { *; }
-dontwarn okhttp3.**
-dontwarn okio.**
