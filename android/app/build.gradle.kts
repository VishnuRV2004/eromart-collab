import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
}

val signing = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use(::load)
}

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
        versionCode = 1
        versionName = "1.0.0"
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
