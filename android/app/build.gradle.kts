import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
}

val signing = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use(::load)
}

val requestedVersionCode = providers.gradleProperty("eromartVersionCode").orElse("1").get()
val apkVersionCode = requestedVersionCode.toIntOrNull()
    ?: error("eromartVersionCode must be an integer.")
require(apkVersionCode in 1..2_100_000_000) { "eromartVersionCode is outside Android's supported range." }
val accountServer = providers.gradleProperty("quickbillAccountServer").orElse(providers.environmentVariable("QUICKBILL_ACCOUNT_SERVER")).orElse("").get()
require(accountServer.isEmpty() || Regex("^https://[A-Za-z0-9.-]+(:[0-9]+)?/?$").matches(accountServer)) { "quickbillAccountServer must be an HTTPS origin." }

val apkVersionName = providers.gradleProperty("eromartVersionName").orElse("1.0.0").get()

// The register's web files live in /app at the repo root and are copied in at build time,
// so the desktop and Android versions always ship the same code.
abstract class BundleWebApp : DefaultTask() {
    @get:InputDirectory
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val source: DirectoryProperty

    @get:OutputDirectory
    abstract val output: DirectoryProperty

    @get:Inject
    abstract val files: FileSystemOperations

    @TaskAction
    fun bundle() {
        files.sync {
            from(source) {
                // Pages that only work when served by server.mjs, and the browser-only worker.
                exclude("owner.*", "operations.*", "shop.*", "sw.js", "manifest.webmanifest")
                into("web")
            }
            into(output)
        }
    }
}

android {
    namespace = "com.eromart.pos"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.eromart.pos"
        minSdk = 26
        targetSdk = 36
        versionCode = apkVersionCode
        versionName = apkVersionName
        buildConfigField("String", "QUICKBILL_ACCOUNT_SERVER", "\"$accountServer\"")
    }

    signingConfigs {
        if (signing.isNotEmpty()) create("release") {
            storeFile = rootProject.file(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("storePassword")
            keyAlias = signing.getProperty("keyAlias")
            keyPassword = signing.getProperty("keyPassword")
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures { buildConfig = true }
}

androidComponents {
    onVariants { variant ->
        val bundle = tasks.register<BundleWebApp>("bundle${variant.name.replaceFirstChar(Char::uppercase)}WebApp") {
            source = rootProject.layout.projectDirectory.dir("../app")
        }
        variant.sources.assets?.addGeneratedSourceDirectory(bundle, BundleWebApp::output)
    }
}

dependencies {
    implementation(libs.androidx.activity)
    implementation(libs.androidx.appcompat)
    implementation(libs.androidx.core)
    implementation(libs.androidx.documentfile)
    implementation(libs.androidx.splashscreen)
    implementation(libs.androidx.webkit)
    implementation(libs.material)
}
