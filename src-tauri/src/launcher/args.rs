use crate::auth::AuthProfile;
use crate::launcher::classpath::classpath_separator;
use crate::mojang::libraries::rules_allow;
use crate::mojang::manifest::{Rule, VersionDetails};
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;

pub struct LaunchArgContext<'a> {
    pub details: &'a VersionDetails,
    pub auth: &'a AuthProfile,
    pub game_dir: &'a Path,
    pub assets_dir: &'a Path,
    pub libraries_dir: &'a Path,
    pub natives_dir: &'a Path,
    pub classpath: &'a str,
    pub main_class: &'a str,
    pub min_ram_mb: Option<u32>,
    pub max_ram_mb: Option<u32>,
    pub extra_jvm_args: &'a [String],
    pub extra_game_args: &'a [String],
}

pub fn build_launch_args(ctx: &LaunchArgContext<'_>) -> Vec<String> {
    let mut vars = HashMap::new();
    vars.insert("${auth_player_name}", ctx.auth.username.clone());
    vars.insert("${version_name}", ctx.details.id.clone());
    vars.insert(
        "${game_directory}",
        ctx.game_dir.to_string_lossy().to_string(),
    );
    vars.insert(
        "${assets_root}",
        ctx.assets_dir.to_string_lossy().to_string(),
    );
    vars.insert(
        "${game_assets}",
        ctx.assets_dir.to_string_lossy().to_string(),
    );
    vars.insert("${assets_index_name}", ctx.details.assets.clone());
    vars.insert("${auth_uuid}", ctx.auth.uuid.clone());
    vars.insert("${auth_access_token}", ctx.auth.access_token.clone());
    vars.insert("${auth_session}", ctx.auth.access_token.clone());
    vars.insert("${user_type}", ctx.auth.user_type.clone());
    vars.insert("${version_type}", ctx.details.version_type.clone());
    vars.insert("${user_properties}", "{}".to_string());
    vars.insert(
        "${natives_directory}",
        ctx.natives_dir.to_string_lossy().to_string(),
    );
    vars.insert("${launcher_name}", "LaikaMC".to_string());
    vars.insert("${launcher_version}", "0.1.0".to_string());
    vars.insert("${classpath}", ctx.classpath.to_string());
    vars.insert(
        "${library_directory}",
        ctx.libraries_dir.to_string_lossy().to_string(),
    );
    vars.insert("${classpath_separator}", classpath_separator().to_string());
    vars.insert("${clientid}", "0".to_string());
    vars.insert("${auth_xuid}", "0".to_string());

    let mut args = Vec::new();
    if let Some(min_ram) = ctx.min_ram_mb {
        args.push(format!("-Xms{min_ram}M"));
    }
    if let Some(max_ram) = ctx.max_ram_mb {
        args.push(format!("-Xmx{max_ram}M"));
    }

    let has_modern_jvm = ctx
        .details
        .arguments
        .as_ref()
        .and_then(|a| a.jvm.as_ref())
        .is_some();

    if has_modern_jvm {
        if let Some(jvm_list) = ctx.details.arguments.as_ref().and_then(|a| a.jvm.as_ref()) {
            collect_argument_values(jvm_list, &vars, &mut args);
        }
    } else {
        args.push(format!(
            "-Djava.library.path={}",
            ctx.natives_dir.to_string_lossy()
        ));
        args.push("-cp".to_string());
        args.push(ctx.classpath.to_string());
    }

    for extra in ctx.extra_jvm_args {
        args.push(substitute_vars(extra, &vars));
    }

    args.push(ctx.main_class.to_string());

    if let Some(game_list) = ctx
        .details
        .arguments
        .as_ref()
        .and_then(|a| a.game.as_ref())
    {
        collect_argument_values(game_list, &vars, &mut args);
    } else if let Some(legacy) = &ctx.details.minecraft_arguments {
        for token in legacy.split_whitespace() {
            args.push(substitute_vars(token, &vars));
        }
    } else {
        append_default_game_args(&mut args, ctx);
    }

    for extra in ctx.extra_game_args {
        args.push(substitute_vars(extra, &vars));
    }

    args
}

fn append_default_game_args(args: &mut Vec<String>, ctx: &LaunchArgContext<'_>) {
    args.extend([
        "--username".to_string(),
        ctx.auth.username.clone(),
        "--version".to_string(),
        ctx.details.id.clone(),
        "--gameDir".to_string(),
        ctx.game_dir.to_string_lossy().to_string(),
        "--assetsDir".to_string(),
        ctx.assets_dir.to_string_lossy().to_string(),
        "--assetIndex".to_string(),
        ctx.details.assets.clone(),
        "--uuid".to_string(),
        ctx.auth.uuid.clone(),
        "--accessToken".to_string(),
        ctx.auth.access_token.clone(),
        "--userType".to_string(),
        ctx.auth.user_type.clone(),
    ]);
}

fn collect_argument_values(
    items: &[Value],
    vars: &HashMap<&str, String>,
    out: &mut Vec<String>,
) {
    for item in items {
        match item {
            Value::String(s) => out.push(substitute_vars(s, vars)),
            Value::Object(map) => {
                let allowed = match map.get("rules") {
                    Some(rules_val) => {
                        let parsed: Result<Vec<Rule>, _> =
                            serde_json::from_value(rules_val.clone());
                        match parsed {
                            Ok(rules) => {
                                let has_feature_rule =
                                    rules.iter().any(|r| r.features.is_some());
                                if has_feature_rule {
                                    false
                                } else {
                                    rules_allow(&Some(rules))
                                }
                            }
                            Err(_) => false,
                        }
                    }
                    None => true,
                };
                if !allowed {
                    continue;
                }
                if let Some(val) = map.get("value") {
                    match val {
                        Value::String(s) => out.push(substitute_vars(s, vars)),
                        Value::Array(arr) => {
                            for entry in arr {
                                if let Some(s) = entry.as_str() {
                                    out.push(substitute_vars(s, vars));
                                }
                            }
                        }
                        _ => {}
                    }
                }
            }
            _ => {}
        }
    }
}

fn substitute_vars(input: &str, vars: &HashMap<&str, String>) -> String {
    let mut result = input.to_string();
    for (k, v) in vars {
        if result.contains(k) {
            result = result.replace(k, v);
        }
    }
    result
}
