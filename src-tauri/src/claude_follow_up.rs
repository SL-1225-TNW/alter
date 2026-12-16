use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::time::{Duration, Instant};

#[derive(Default)]
pub(super) struct Foreground(BTreeMap<String, Tool>);

struct Tool {
    due: Instant,
    attempts: u8,
    request: Option<String>,
}

impl Foreground {
    pub(super) fn observe(&mut self, event: &Value, now: Instant) {
        if !event["parent_tool_use_id"].is_null() {
            return;
        }
        match event["type"].as_str() {
            Some("assistant" | "user") => {
                let Some(blocks) = event["message"]["content"].as_array() else { return };
                for block in blocks {
                    if block["type"] == "tool_result" {
                        if let Some(id) = block["tool_use_id"].as_str() {
                            self.0.remove(id);
                        }
                    } else if event["type"] == "assistant" && block["type"] == "tool_use"
                        && matches!(block["name"].as_str(), Some("Bash" | "PowerShell" | "Agent" | "Task"))
                        && block["input"]["run_in_background"] != true
                    {
                        if let Some(id) = block["id"].as_str().filter(|id| !id.is_empty()) {
                            self.0.entry(id.to_owned()).or_insert(Tool {
                                due: now + Duration::from_secs(3),
                                attempts: 0,
                                request: None,
                            });
                        }
                    }
                }
            }
            Some("system") if event["is_backgrounded"] == true || event["subtype"] == "task_notification" => {
                if let Some(id) = event["tool_use_id"].as_str() {
                    self.0.remove(id);
                }
            }
            Some("control_response") => {
                let response = &event["response"];
                let Some(request) = response["request_id"].as_str() else { return };
                self.0.retain(|_, tool| {
                    if tool.request.as_deref() != Some(request) { return true; }
                    if response["subtype"] == "success" && response["response"]["backgrounded"] == false && tool.attempts < 6 {
                        tool.request = None;
                        tool.due = now + Duration::from_secs(1);
                        return true;
                    }
                    false
                });
            }
            Some("result") => self.0.clear(),
            _ => {}
        }
    }

    pub(super) fn next(&mut self, now: Instant) -> Option<Value> {
        let (id, tool) = self.0.iter_mut().find(|(_, tool)| tool.request.is_none() && tool.due <= now)?;
        tool.attempts += 1;
        tool.request = Some(uuid::Uuid::new_v4().to_string());
        Some(json!({
            "type": "control_request",
            "request_id": tool.request,
            "request": { "subtype": "background_tasks", "tool_use_id": id },
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn targets_only_live_foreground_tools_in_the_parent_turn() {
        let now = Instant::now();
        let mut tools = Foreground::default();
        tools.observe(&json!({"type":"assistant","message":{"content":[
            {"type":"tool_use","name":"Bash","id":"done"},
            {"type":"tool_use","name":"Read","id":"read"},
            {"type":"tool_use","name":"Task","id":"moved"},
            {"type":"tool_use","name":"Agent","id":"active"},
            {"type":"tool_use","name":"PowerShell","id":"background","input":{"run_in_background":true}}
        ]}}), now);
        tools.observe(&json!({"type":"assistant","parent_tool_use_id":"active","message":{"content":[
            {"type":"tool_use","name":"Bash","id":"child"}
        ]}}), now);
        tools.observe(&json!({"type":"system","subtype":"task_started","tool_use_id":"moved","is_backgrounded":true}), now);
        tools.observe(&json!({"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"done"}]}}), now);
        assert!(tools.next(now + Duration::from_millis(2999)).is_none());
        let request = tools.next(now + Duration::from_secs(3)).unwrap();
        assert_eq!(request["request"], json!({"subtype":"background_tasks","tool_use_id":"active"}));
        assert!(tools.next(now + Duration::from_secs(20)).is_none());
    }

    #[test]
    fn registration_retry_is_bounded_and_requires_a_matching_negative_receipt() {
        for success in [true, false] {
            let mut tools = Foreground::default();
            let mut now = Instant::now();
            tools.observe(&json!({"type":"assistant","message":{"content":[{"type":"tool_use","name":"Bash","id":"b"}]}}), now);
            now += Duration::from_secs(3);
            for attempt in 1..=6 {
                let request = tools.next(now).unwrap();
                let moved = success && attempt == 2;
                let mut response = json!({"type":"control_response","response":{"subtype":"success","request_id":"wrong","response":{"backgrounded":moved}}});
                tools.observe(&response, now);
                assert!(tools.next(now + Duration::from_secs(2)).is_none());
                response["response"]["request_id"] = request["request_id"].clone();
                tools.observe(&response, now);
                assert!(tools.next(now).is_none());
                now += Duration::from_secs(1);
                if moved { break; }
            }
            assert!(tools.next(now).is_none());
        }
    }
}
