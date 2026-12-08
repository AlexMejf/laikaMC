use crate::error::LaikaResult;
use crate::mojang::downloader::{download_batch, DownloadTask, ProgressEmitter};
use crate::mojang::manifest::AssetIndexRef;
use crate::state::AppState;
use serde::Deserialize;
use std::collections::HashMap;

const RESOURCES_BASE_URL: &str = "https://resources.download.minecraft.net";

#[derive(Debug, Deserialize)]
struct AssetIndexFile {
    objects: HashMap<String, AssetObject>,
}

#[derive(Debug, Deserialize)]
struct AssetObject {
    hash: String,
    #[allow(dead_code)]
    size: u64,
}

pub async fn download_assets(
    state: &AppState,
    asset_index: &AssetIndexRef,
    emitter: Option<&ProgressEmitter>,
) -> LaikaResult<()> {
    let assets_dir = state.assets_dir();
    let index_path = assets_dir
        .join("indexes")
        .join(format!("{}.json", asset_index.id));

    let index_task = DownloadTask {
        url: asset_index.url.clone(),
        dest: index_path.clone(),
        sha1: Some(asset_index.sha1.clone()),
        sha512: None,
        label: format!("indexes/{}.json", asset_index.id),
    };
    download_batch(&state.http, vec![index_task], "Índice de Assets", emitter).await?;

    let raw = tokio::fs::read_to_string(&index_path).await?;
    let parsed: AssetIndexFile = serde_json::from_str(&raw)?;

    let objects_dir = assets_dir.join("objects");
    let mut tasks = Vec::with_capacity(parsed.objects.len());

    for (name, obj) in parsed.objects {
        if obj.hash.len() < 2 {
            continue;
        }
        let prefix = &obj.hash[0..2];
        let dest = objects_dir.join(prefix).join(&obj.hash);
        let url = format!("{RESOURCES_BASE_URL}/{prefix}/{}", obj.hash);
        tasks.push(DownloadTask {
            url,
            dest,
            sha1: Some(obj.hash),
            sha512: None,
            label: name,
        });
    }

    download_batch(&state.http, tasks, "Assets", emitter).await?;
    Ok(())
}
