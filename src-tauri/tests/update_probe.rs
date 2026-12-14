#![cfg(all(target_os = "macos", target_arch = "aarch64", feature = "updater-test"))]
use std::{fs, process::Command};
use tauri_plugin_updater::UpdaterExt;
#[tokio::test]
async fn replaces_disposable_bundle_with_verified_download() {
    let tmp = tempfile::Builder::new()
        .suffix(".noindex")
        .tempdir()
        .unwrap();
    let dir = tmp.path();
    let exe = dir.join("Probe.app/Contents/MacOS/probe");
    fs::create_dir_all(exe.parent().unwrap()).unwrap();
    fs::write(&exe, "version A").unwrap();
    let cli = std::env::current_dir()
        .unwrap()
        .join("../node_modules/.bin/tauri");
    let run = |program: &std::path::Path, args: &[&str]| {
        assert!(Command::new(program)
            .args(args)
            .current_dir(dir)
            .env("COPYFILE_DISABLE", "1")
            .output()
            .unwrap()
            .status
            .success())
    };
    run(&cli, &["signer", "generate", "--ci", "-w", "probe.key"]);
    fs::create_dir_all(dir.join("new/Probe.app/Contents/MacOS")).unwrap();
    fs::write(dir.join("new/Probe.app/Contents/MacOS/probe"), "version B").unwrap();
    run(
        std::path::Path::new("/usr/bin/tar"),
        &["czf", "probe.tar.gz", "-C", "new", "Probe.app"],
    );
    run(
        &cli,
        &[
            "signer",
            "sign",
            "-f",
            "probe.key",
            "-p",
            "",
            "probe.tar.gz",
        ],
    );
    let public = fs::read_to_string(dir.join("probe.key.pub")).unwrap();
    let sig = fs::read_to_string(dir.join("probe.tar.gz.sig")).unwrap();
    let archive = fs::read(dir.join("probe.tar.gz")).unwrap();
    let server = tiny_http::Server::http("127.0.0.1:0").unwrap();
    let base = format!("http://{}", server.server_addr());
    let manifest = serde_json::json!({"version":"99.0.0","platforms":{"darwin-aarch64":{"signature":sig,"url":format!("{base}/probe")}}});
    std::thread::spawn(move || {
        for req in server.incoming_requests().take(2) {
            let bytes = if req.url() == "/latest.json" {
                manifest.to_string().into_bytes()
            } else {
                archive.clone()
            };
            req.respond(tiny_http::Response::from_data(bytes)).unwrap();
        }
    });
    let mut ctx = tauri::test::mock_context(tauri::test::noop_assets());
    ctx.config_mut().plugins.0.insert("updater".into(),serde_json::json!({"pubkey":public,"dangerousInsecureTransportProtocol":true,"endpoints":[format!("{base}/latest.json")]}));
    let app = tauri::test::mock_builder()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .build(ctx)
        .unwrap();
    let update = app
        .updater_builder()
        .executable_path(&exe)
        .no_proxy()
        .build()
        .unwrap()
        .check()
        .await
        .unwrap()
        .unwrap();
    let bytes = update.download(|_, _| {}, || {}).await.unwrap();
    assert_eq!(fs::read_to_string(&exe).unwrap(), "version A");
    update.install(bytes).unwrap();
    assert_eq!(fs::read_to_string(&exe).unwrap(), "version B");
}
