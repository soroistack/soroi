//! gitd: git over HTTP and SSH, and the front door that proxies everything else to the web app.

pub mod flags;
pub mod gitcmd;
pub mod http;
pub mod internal_api;
pub mod proxy;
pub mod push;
pub mod push_through;
pub mod refs;
pub mod smart_http;
pub mod ssh;
pub mod web;
