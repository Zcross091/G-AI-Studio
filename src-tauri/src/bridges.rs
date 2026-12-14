use std::collections::HashMap;
use std::fs;
use std::path::{Component, Path, PathBuf};

use tauri::{AppHandle, Emitter};
use tauri_plugin_opener::OpenerExt;

use crate::models::{
    BridgeExportProgressEvent, BridgeExportResult, BridgeFile, BridgeTemplate,
    BridgeValidationResult,
};
use crate::storage;

const ROBLOX_PLUGIN_LUA: &str = r#"-- G AI Studio Companion Plugin for Roblox Studio
-- Save into %LOCALAPPDATA%\Roblox\Plugins\GAIStudioMCP.server.lua
-- Ensure "Allow HTTP Requests" is enabled in Game Settings -> Security (and Studio Plugins HTTP access).

local HttpService = game:GetService("HttpService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")
local Selection = game:GetService("Selection")

local BRIDGE_BASE = "http://127.0.0.1:44755"
local POLL_INTERVAL = 0.25

local toolbar = plugin:CreateToolbar("G AI Studio")
local toggleBtn = toolbar:CreateButton(
	"MCPBridge",
	"Toggle G AI Studio MCP Bridge",
	"rbxasset://textures/ui/GuiImagePlaceholder.png"
)

local active = true
toggleBtn:SetActive(active)
toggleBtn.Click:Connect(function()
	active = not active
	toggleBtn:SetActive(active)
	print("[G AI Studio MCP] Bridge " .. (active and "enabled" or "paused"))
end)

local TOOLS = {
	{
		name = "list_workspace",
		description = "List instances in Workspace or a specified Roblox service path.",
		annotations = { readOnlyHint = true, destructiveHint = false },
		inputSchema = {
			type = "object",
			properties = {
				service = { type = "string", description = "Service name (Workspace, ReplicatedStorage, ServerScriptService, StarterGui)" },
				maxDepth = { type = "integer", description = "Maximum hierarchy depth (default 3)" },
			},
		},
	},
	{
		name = "read_script",
		description = "Read Luau source code from a Script, LocalScript, or ModuleScript by full path.",
		annotations = { readOnlyHint = true, destructiveHint = false },
		inputSchema = {
			type = "object",
			properties = {
				path = { type = "string", description = "Dot-separated path e.g. ServerScriptService.Main" },
			},
			required = { "path" },
		},
	},
	{
		name = "get_instance_properties",
		description = "Inspect key properties and current selection of a Roblox instance.",
		annotations = { readOnlyHint = true, destructiveHint = false },
		inputSchema = {
			type = "object",
			properties = {
				path = { type = "string", description = "Dot-separated instance path (optional: defaults to current selection)" },
			},
		},
	},
	{
		name = "create_instance",
		description = "Create a new Instance inside Roblox Studio under a parent path.",
		annotations = { readOnlyHint = false, destructiveHint = false },
		inputSchema = {
			type = "object",
			properties = {
				className = { type = "string", description = "Roblox ClassName e.g. Part, Folder, Script, LocalScript, ModuleScript" },
				name = { type = "string", description = "Instance Name" },
				parentPath = { type = "string", description = "Parent path e.g. Workspace or ServerScriptService" },
			},
			required = { "className" },
		},
	},
	{
		name = "set_properties",
		description = "Update Position, Size, Color, Anchored, or Name on an Instance.",
		annotations = { readOnlyHint = false, destructiveHint = false },
		inputSchema = {
			type = "object",
			properties = {
				path = { type = "string", description = "Dot-separated path to target Instance" },
				name = { type = "string" },
				anchored = { type = "boolean" },
				position = { type = "array", items = { type = "number" }, description = "[x, y, z]" },
				size = { type = "array", items = { type = "number" }, description = "[x, y, z]" },
			},
			required = { "path" },
		},
	},
	{
		name = "write_script",
		description = "Replace or update the Luau Source of a Script, LocalScript, or ModuleScript.",
		annotations = { readOnlyHint = false, destructiveHint = true },
		inputSchema = {
			type = "object",
			properties = {
				path = { type = "string", description = "Dot-separated path to script instance" },
				source = { type = "string", description = "Complete Luau source code" },
			},
			required = { "path", "source" },
		},
	},
	{
		name = "delete_instance",
		description = "Remove an Instance from the DataModel (recorded in Undo history).",
		annotations = { readOnlyHint = false, destructiveHint = true },
		inputSchema = {
			type = "object",
			properties = {
				path = { type = "string", description = "Dot-separated instance path" },
			},
			required = { "path" },
		},
	},
}

local function resolvePath(pathStr)
	if not pathStr or pathStr == "" then
		return nil
	end
	local segments = string.split(pathStr, ".")
	local current = game
	for idx, seg in ipairs(segments) do
		if idx == 1 then
			local ok, svc = pcall(function() return game:GetService(seg) end)
			if ok and svc then
				current = svc
			else
				current = game:FindFirstChild(seg)
			end
		else
			if not current then return nil end
			current = current:FindFirstChild(seg)
		end
	end
	return current
end

local function serializeTree(inst, depth, maxDepth)
	local node = {
		name = inst.Name,
		className = inst.ClassName,
		path = inst:GetFullName(),
	}
	if depth < maxDepth then
		local children = {}
		for _, child in ipairs(inst:GetChildren()) do
			table.insert(children, serializeTree(child, depth + 1, maxDepth))
		end
		if #children > 0 then
			node.children = children
		end
	end
	return node
end

local function handleToolCall(name, args)
	args = args or {}
	if name == "list_workspace" then
		local svcName = args.service or "Workspace"
		local maxDepth = tonumber(args.maxDepth) or 3
		local root = resolvePath(svcName)
		if not root then
			return { isError = true, text = "Service or path not found: " .. tostring(svcName) }
		end
		return { isError = false, text = HttpService:JSONEncode(serializeTree(root, 0, maxDepth)) }
	elseif name == "read_script" then
		local inst = resolvePath(args.path)
		if not inst or not inst:IsA("LuaSourceContainer") then
			return { isError = true, text = "Script not found at path: " .. tostring(args.path) }
		end
		return { isError = false, text = inst.Source }
	elseif name == "get_instance_properties" then
		local inst = args.path and resolvePath(args.path) or Selection:Get()[1]
		if not inst then
			return { isError = true, text = "No instance found or selected." }
		end
		local info = {
			name = inst.Name,
			className = inst.ClassName,
			path = inst:GetFullName(),
		}
		if inst:IsA("BasePart") then
			info.position = { inst.Position.X, inst.Position.Y, inst.Position.Z }
			info.size = { inst.Size.X, inst.Size.Y, inst.Size.Z }
			info.anchored = inst.Anchored
		end
		return { isError = false, text = HttpService:JSONEncode(info) }
	elseif name == "create_instance" then
		local parent = resolvePath(args.parentPath or "Workspace")
		if not parent then
			return { isError = true, text = "Parent path not found." }
		end
		ChangeHistoryService:SetWaypoint("G AI Studio: Create " .. tostring(args.className))
		local ok, created = pcall(function()
			local obj = Instance.new(args.className)
			if args.name then obj.Name = args.name end
			obj.Parent = parent
			return obj
		end)
		if not ok then
			return { isError = true, text = "Failed to create Instance: " .. tostring(created) }
		end
		return { isError = false, text = "Created " .. created:GetFullName() }
	elseif name == "set_properties" then
		local inst = resolvePath(args.path)
		if not inst then
			return { isError = true, text = "Instance not found: " .. tostring(args.path) }
		end
		ChangeHistoryService:SetWaypoint("G AI Studio: Set properties")
		if args.name then inst.Name = tostring(args.name) end
		if inst:IsA("BasePart") then
			if args.anchored ~= nil then inst.Anchored = args.anchored == true end
			if type(args.position) == "table" and #args.position == 3 then
				inst.Position = Vector3.new(args.position[1], args.position[2], args.position[3])
			end
			if type(args.size) == "table" and #args.size == 3 then
				inst.Size = Vector3.new(args.size[1], args.size[2], args.size[3])
			end
		end
		return { isError = false, text = "Updated " .. inst:GetFullName() }
	elseif name == "write_script" then
		local inst = resolvePath(args.path)
		if not inst or not inst:IsA("LuaSourceContainer") then
			return { isError = true, text = "Script not found: " .. tostring(args.path) }
		end
		ChangeHistoryService:SetWaypoint("G AI Studio: Edit script")
		inst.Source = tostring(args.source or "")
		return { isError = false, text = "Updated script " .. inst:GetFullName() }
	elseif name == "delete_instance" then
		local inst = resolvePath(args.path)
		if not inst or inst == game then
			return { isError = true, text = "Instance not found or protected." }
		end
		ChangeHistoryService:SetWaypoint("G AI Studio: Delete " .. inst.Name)
		inst.Parent = nil
		return { isError = false, text = "Removed " .. tostring(args.path) }
	end
	return { isError = true, text = "Unknown tool: " .. tostring(name) }
end

task.spawn(function()
	while true do
		if active then
			local ok, res = pcall(function()
				return HttpService:RequestAsync({
					Url = BRIDGE_BASE .. "/plugin/poll",
					Method = "GET",
				})
			end)
			if ok and res.Success and res.Body and res.Body ~= "" then
				local parsedOk, job = pcall(function() return HttpService:JSONDecode(res.Body) end)
				if parsedOk and type(job) == "table" and job.jobId then
					local payload
					if job.method == "tools/list" then
						payload = { tools = TOOLS }
					elseif job.method == "tools/call" then
						local out = handleToolCall(job.toolName, job.arguments)
						payload = {
							isError = out.isError,
							content = { { type = "text", text = out.text } },
						}
					end
					pcall(function()
						HttpService:RequestAsync({
							Url = BRIDGE_BASE .. "/plugin/reply",
							Method = "POST",
							Headers = { ["Content-Type"] = "application/json" },
							Body = HttpService:JSONEncode({
								jobId = job.jobId,
								result = payload,
							}),
						})
					end)
				end
			end
		end
		task.wait(POLL_INTERVAL)
	end
end)
"#;

const GODOT_PLUGIN_CFG: &str = r#"[plugin]

name="G AI Studio MCP"
description="Localhost JSON-RPC 2.0 MCP bridge connecting Godot 4 Editor directly to G AI Studio."
author="G AI Studio"
version="1.0.0"
script="plugin.gd"
"#;

const GODOT_PLUGIN_GD: &str = r#"@tool
extends EditorPlugin

const PORT := 6505
var _server := TCPServer.new()

const TOOLS := [
	{
		"name": "get_scene_tree",
		"description": "List nodes in the currently open Godot 4 edited scene.",
		"annotations": { "readOnlyHint": true, "destructiveHint": false },
		"inputSchema": {
			"type": "object",
			"properties": {
				"maxDepth": { "type": "integer", "description": "Maximum tree depth (default 4)" }
			}
		}
	},
	{
		"name": "inspect_node",
		"description": "Inspect node type, script path, and transform properties by NodePath.",
		"annotations": { "readOnlyHint": true, "destructiveHint": false },
		"inputSchema": {
			"type": "object",
			"properties": {
				"nodePath": { "type": "string", "description": "Path relative to scene root e.g. Player/Sprite2D" }
			},
			"required": ["nodePath"]
		}
	},
	{
		"name": "read_script",
		"description": "Read a GDScript or text resource from res://.",
		"annotations": { "readOnlyHint": true, "destructiveHint": false },
		"inputSchema": {
			"type": "object",
			"properties": {
				"resPath": { "type": "string", "description": "Resource path starting with res://" }
			},
			"required": ["resPath"]
		}
	},
	{
		"name": "create_node",
		"description": "Add a new Godot node to the active edited scene.",
		"annotations": { "readOnlyHint": false, "destructiveHint": false },
		"inputSchema": {
			"type": "object",
			"properties": {
				"nodeType": { "type": "string", "description": "Class name e.g. Node2D, CharacterBody3D, Sprite2D" },
				"name": { "type": "string", "description": "Node name" },
				"parentPath": { "type": "string", "description": "Parent NodePath (empty = scene root)" }
			},
			"required": ["nodeType", "name"]
		}
	},
	{
		"name": "set_node_property",
		"description": "Set a property on a node in the current edited scene.",
		"annotations": { "readOnlyHint": false, "destructiveHint": false },
		"inputSchema": {
			"type": "object",
			"properties": {
				"nodePath": { "type": "string" },
				"property": { "type": "string" },
				"valueJson": { "type": "string", "description": "JSON-encoded value or numeric array" }
			},
			"required": ["nodePath", "property", "valueJson"]
		}
	},
	{
		"name": "write_script",
		"description": "Write or update a GDScript file under res:// and refresh filesystem.",
		"annotations": { "readOnlyHint": false, "destructiveHint": true },
		"inputSchema": {
			"type": "object",
			"properties": {
				"resPath": { "type": "string", "description": "Path starting with res://" },
				"content": { "type": "string", "description": "Complete GDScript file contents" }
			},
			"required": ["resPath", "content"]
		}
	}
]

func _enter_tree() -> void:
	var err := _server.listen(PORT, "127.0.0.1")
	if err == OK:
		print("[G AI Studio MCP] Listening on http://127.0.0.1:%d/mcp" % PORT)
	else:
		push_warning("[G AI Studio MCP] Port %d unavailable (err=%d)" % [PORT, err])

func _exit_tree() -> void:
	_server.stop()

func _process(_delta: float) -> void:
	while _server.is_connection_available():
		var peer := _server.take_connection()
		if peer:
			_handle_peer(peer)

func _handle_peer(peer: StreamPeerTCP) -> void:
	peer.poll()
	var deadline := Time.get_ticks_msec() + 500
	var raw := ""
	while Time.get_ticks_msec() < deadline:
		peer.poll()
		var avail := peer.get_available_bytes()
		if avail > 0:
			raw += peer.get_utf8_string(avail)
			var hdr_end := raw.find("\r\n\r\n")
			if hdr_end != -1:
				var body := raw.substr(hdr_end + 4)
				if body.length() > 0:
					break
		OS.delay_msec(5)
	var sep := raw.find("\r\n\r\n")
	var body_str := raw.substr(sep + 4) if sep != -1 else raw
	var response_obj := _dispatch_rpc(body_str)
	var json_body := JSON.stringify(response_obj)
	var http := "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: %d\r\nConnection: close\r\n\r\n%s" % [json_body.to_utf8_buffer().size(), json_body]
	peer.put_data(http.to_utf8_buffer())
	peer.disconnect_from_host()

func _dispatch_rpc(body_str: String) -> Dictionary:
	var parsed = JSON.parse_string(body_str)
	if typeof(parsed) != TYPE_DICTIONARY:
		return { "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": "Invalid JSON" } }
	var id = parsed.get("id", null)
	var method := str(parsed.get("method", ""))
	if method == "initialize":
		return {
			"jsonrpc": "2.0",
			"id": id,
			"result": {
				"protocolVersion": "2024-11-05",
				"capabilities": { "tools": {} },
				"serverInfo": { "name": "Godot 4 Editor Bridge", "version": "1.0.0" }
			}
		}
	elif method == "notifications/initialized":
		return { "jsonrpc": "2.0", "id": id, "result": {} }
	elif method == "tools/list":
		return { "jsonrpc": "2.0", "id": id, "result": { "tools": TOOLS } }
	elif method == "tools/call":
		var params: Dictionary = parsed.get("params", {})
		var out := _call_tool(str(params.get("name", "")), params.get("arguments", {}))
		return {
			"jsonrpc": "2.0",
			"id": id,
			"result": {
				"isError": out.get("isError", false),
				"content": [{ "type": "text", "text": str(out.get("text", "")) }]
			}
		}
	return { "jsonrpc": "2.0", "id": id, "error": { "code": -32601, "message": "Method not found: " + method } }

func _serialize_node(node: Node, depth: int, max_depth: int) -> Dictionary:
	var d := { "name": node.name, "type": node.get_class(), "path": str(node.get_path()) }
	if depth < max_depth:
		var kids := []
		for c in node.get_children():
			kids.append(_serialize_node(c, depth + 1, max_depth))
		if kids.size() > 0:
			d["children"] = kids
	return d

func _call_tool(tool_name: String, args: Dictionary) -> Dictionary:
	var root := EditorInterface.get_edited_scene_root()
	if tool_name == "get_scene_tree":
		if root == null:
			return { "isError": true, "text": "No scene currently open in Godot Editor." }
		return { "isError": false, "text": JSON.stringify(_serialize_node(root, 0, int(args.get("maxDepth", 4)))) }
	elif tool_name == "inspect_node":
		if root == null:
			return { "isError": true, "text": "No open scene." }
		var n := root.get_node_or_null(str(args.get("nodePath", "")))
		if n == null:
			return { "isError": true, "text": "Node not found." }
		var info := { "name": n.name, "type": n.get_class(), "script": str(n.get_script()) }
		if n is Node2D:
			info["position"] = [n.position.x, n.position.y]
		elif n is Node3D:
			info["position"] = [n.position.x, n.position.y, n.position.z]
		return { "isError": false, "text": JSON.stringify(info) }
	elif tool_name == "read_script":
		var p := str(args.get("resPath", ""))
		if not p.begins_with("res://") or not FileAccess.file_exists(p):
			return { "isError": true, "text": "File not found: " + p }
		return { "isError": false, "text": FileAccess.get_file_as_string(p) }
	elif tool_name == "create_node":
		if root == null:
			return { "isError": true, "text": "No open scene." }
		var parent := root if str(args.get("parentPath", "")) == "" else root.get_node_or_null(str(args.get("parentPath", "")))
		if parent == null:
			return { "isError": true, "text": "Parent node not found." }
		var instance = ClassDB.instantiate(str(args.get("nodeType", "Node")))
		if not instance or not (instance is Node):
			return { "isError": true, "text": "Invalid node class." }
		instance.name = str(args.get("name", "NewNode"))
		parent.add_child(instance)
		instance.owner = root
		return { "isError": false, "text": "Created node " + str(instance.get_path()) }
	elif tool_name == "set_node_property":
		if root == null:
			return { "isError": true, "text": "No open scene." }
		var target := root.get_node_or_null(str(args.get("nodePath", "")))
		if target == null:
			return { "isError": true, "text": "Node not found." }
		var prop := str(args.get("property", ""))
		var val = JSON.parse_string(str(args.get("valueJson", "null")))
		target.set(prop, val)
		return { "isError": false, "text": "Set %s.%s" % [target.name, prop] }
	elif tool_name == "write_script":
		var p := str(args.get("resPath", ""))
		if not p.begins_with("res://"):
			return { "isError": true, "text": "Path must start with res://" }
		var f := FileAccess.open(p, FileAccess.WRITE)
		if f == null:
			return { "isError": true, "text": "Unable to open file for writing: " + p }
		f.store_string(str(args.get("content", "")))
		f.close()
		EditorInterface.get_resource_filesystem().scan()
		return { "isError": false, "text": "Wrote " + p }
	return { "isError": true, "text": "Unknown tool: " + tool_name }
"#;

const UNITY_BRIDGE_CS: &str = r#"// G AI Studio MCP Bridge for Unity Editor
// Save into Assets/Editor/GAIStudioMcpBridge.cs
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace GAIStudio.MCP
{
    [InitializeOnLoad]
    public static class GAIStudioMcpBridge
    {
        private const string ListenUrl = "http://127.0.0.1:6506/";
        private static HttpListener _listener;
        private static Thread _thread;
        private static readonly ConcurrentQueue<Action> MainThreadQueue = new ConcurrentQueue<Action>();

        static GAIStudioMcpBridge()
        {
            EditorApplication.update += DrainQueue;
            AssemblyReloadEvents.beforeAssemblyReload += StopServer;
            EditorApplication.quitting += StopServer;
            StartServer();
        }

        private static void StartServer()
        {
            if (_listener != null && _listener.IsListening) return;
            try
            {
                _listener = new HttpListener();
                _listener.Prefixes.Add(ListenUrl);
                _listener.Start();
                _thread = new Thread(ListenLoop) { IsBackground = true };
                _thread.Start();
                Debug.Log("[G AI Studio MCP] Unity bridge listening on " + ListenUrl + "mcp");
            }
            catch (Exception ex)
            {
                Debug.LogWarning("[G AI Studio MCP] Could not start listener: " + ex.Message);
            }
        }

        private static void StopServer()
        {
            try { _listener?.Stop(); _listener?.Close(); } catch { }
            _listener = null;
        }

        private static void DrainQueue()
        {
            while (MainThreadQueue.TryDequeue(out var act))
            {
                try { act(); } catch (Exception ex) { Debug.LogError(ex); }
            }
        }

        private static void ListenLoop()
        {
            while (_listener != null && _listener.IsListening)
            {
                try
                {
                    var ctx = _listener.GetContext();
                    ThreadPool.QueueUserWorkItem(_ => HandleContext(ctx));
                }
                catch { break; }
            }
        }

        private static void HandleContext(HttpListenerContext ctx)
        {
            string body;
            using (var reader = new StreamReader(ctx.Request.InputStream, Encoding.UTF8))
                body = reader.ReadToEnd();

            string responseJson = null;
            using (var done = new ManualResetEventSlim(false))
            {
                MainThreadQueue.Enqueue(() =>
                {
                    try { responseJson = DispatchRpc(body); }
                    catch (Exception ex) { responseJson = "{\"jsonrpc\":\"2.0\",\"id\":null,\"error\":{\"code\":-32603,\"message\":\"" + Escape(ex.Message) + "\"}}"; }
                    finally { done.Set(); }
                });
                done.Wait(TimeSpan.FromSeconds(10));
            }

            if (string.IsNullOrEmpty(responseJson))
                responseJson = "{\"jsonrpc\":\"2.0\",\"id\":null,\"error\":{\"code\":-32000,\"message\":\"Unity main thread timed out.\"}}";

            var bytes = Encoding.UTF8.GetBytes(responseJson);
            ctx.Response.StatusCode = 200;
            ctx.Response.ContentType = "application/json";
            ctx.Response.ContentLength64 = bytes.Length;
            ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
            ctx.Response.Close();
        }

        private static string DispatchRpc(string body)
        {
            var root = MiniJson.Deserialize(body) as Dictionary<string, object>;
            if (root == null) return "{\"jsonrpc\":\"2.0\",\"id\":null,\"error\":{\"code\":-32700,\"message\":\"Invalid JSON\"}}";
            var idJson = root.ContainsKey("id") ? MiniJson.Serialize(root["id"]) : "null";
            var method = root.ContainsKey("method") ? Convert.ToString(root["method"]) : "";

            if (method == "initialize")
            {
                return "{\"jsonrpc\":\"2.0\",\"id\":" + idJson + ",\"result\":{\"protocolVersion\":\"2024-11-05\",\"capabilities\":{\"tools\":{}},\"serverInfo\":{\"name\":\"Unity Editor Bridge\",\"version\":\"1.0.0\"}}}";
            }
            if (method == "notifications/initialized")
            {
                return "{\"jsonrpc\":\"2.0\",\"id\":" + idJson + ",\"result\":{}}";
            }
            if (method == "tools/list")
            {
                return "{\"jsonrpc\":\"2.0\",\"id\":" + idJson + ",\"result\":{\"tools\":" + ToolsSchemaJson() + "}}";
            }
            if (method == "tools/call")
            {
                var p = root.ContainsKey("params") ? root["params"] as Dictionary<string, object> : null;
                var name = p != null && p.ContainsKey("name") ? Convert.ToString(p["name"]) : "";
                var args = p != null && p.ContainsKey("arguments") ? p["arguments"] as Dictionary<string, object> : new Dictionary<string, object>();
                var (isErr, text) = CallTool(name, args ?? new Dictionary<string, object>());
                return "{\"jsonrpc\":\"2.0\",\"id\":" + idJson + ",\"result\":{\"isError\":" + (isErr ? "true" : "false") + ",\"content\":[{\"type\":\"text\",\"text\":\"" + Escape(text) + "\"}]}}";
            }
            return "{\"jsonrpc\":\"2.0\",\"id\":" + idJson + ",\"error\":{\"code\":-32601,\"message\":\"Method not found\"}}";
        }

        private static (bool, string) CallTool(string name, Dictionary<string, object> args)
        {
            switch (name)
            {
                case "get_hierarchy":
                {
                    var scene = SceneManager.GetActiveScene();
                    var roots = new List<object>();
                    foreach (var go in scene.GetRootGameObjects())
                        roots.Add(SerializeGo(go, 0, 3));
                    return (false, MiniJson.Serialize(new Dictionary<string, object> { { "scene", scene.name }, { "roots", roots } }));
                }
                case "inspect_gameobject":
                {
                    var path = args.ContainsKey("name") ? Convert.ToString(args["name"]) : "";
                    var go = string.IsNullOrEmpty(path) ? Selection.activeGameObject : GameObject.Find(path);
                    if (go == null) return (true, "GameObject not found.");
                    var comps = new List<string>();
                    foreach (var c in go.GetComponents<Component>()) if (c != null) comps.Add(c.GetType().Name);
                    var data = new Dictionary<string, object>
                    {
                        { "name", go.name },
                        { "active", go.activeSelf },
                        { "position", new float[] { go.transform.position.x, go.transform.position.y, go.transform.position.z } },
                        { "components", comps }
                    };
                    return (false, MiniJson.Serialize(data));
                }
                case "read_cs_script":
                {
                    var rel = args.ContainsKey("assetPath") ? Convert.ToString(args["assetPath"]) : "";
                    if (!rel.StartsWith("Assets/")) return (true, "assetPath must start with Assets/");
                    var full = Path.GetFullPath(Path.Combine(Application.dataPath, "..", rel));
                    if (!File.Exists(full)) return (true, "File not found: " + rel);
                    return (false, File.ReadAllText(full));
                }
                case "create_gameobject":
                {
                    var goName = args.ContainsKey("name") ? Convert.ToString(args["name"]) : "New GameObject";
                    var go = new GameObject(goName);
                    Undo.RegisterCreatedObjectUndo(go, "G AI Studio Create");
                    EditorSceneManager.MarkSceneDirty(SceneManager.GetActiveScene());
                    return (false, "Created GameObject '" + go.name + "'");
                }
                case "set_transform":
                {
                    var targetName = args.ContainsKey("name") ? Convert.ToString(args["name"]) : "";
                    var go = GameObject.Find(targetName);
                    if (go == null) return (true, "GameObject not found: " + targetName);
                    Undo.RecordObject(go.transform, "G AI Studio Transform");
                    if (args.ContainsKey("position") && args["position"] is List<object> pos && pos.Count == 3)
                        go.transform.position = new Vector3(Convert.ToSingle(pos[0]), Convert.ToSingle(pos[1]), Convert.ToSingle(pos[2]));
                    EditorSceneManager.MarkSceneDirty(SceneManager.GetActiveScene());
                    return (false, "Updated Transform on " + go.name);
                }
                case "write_cs_script":
                {
                    var rel = args.ContainsKey("assetPath") ? Convert.ToString(args["assetPath"]) : "";
                    var content = args.ContainsKey("content") ? Convert.ToString(args["content"]) : "";
                    if (!rel.StartsWith("Assets/")) return (true, "assetPath must start with Assets/");
                    var full = Path.GetFullPath(Path.Combine(Application.dataPath, "..", rel));
                    Directory.CreateDirectory(Path.GetDirectoryName(full));
                    File.WriteAllText(full, content);
                    AssetDatabase.Refresh();
                    return (false, "Wrote " + rel);
                }
                default:
                    return (true, "Unknown tool: " + name);
            }
        }

        private static Dictionary<string, object> SerializeGo(GameObject go, int depth, int maxDepth)
        {
            var dict = new Dictionary<string, object> { { "name", go.name }, { "active", go.activeSelf } };
            if (depth < maxDepth && go.transform.childCount > 0)
            {
                var children = new List<object>();
                for (int i = 0; i < go.transform.childCount; i++)
                    children.Add(SerializeGo(go.transform.GetChild(i).gameObject, depth + 1, maxDepth));
                dict["children"] = children;
            }
            return dict;
        }

        private static string ToolsSchemaJson() => "[" +
            "{\"name\":\"get_hierarchy\",\"description\":\"List GameObjects in the active Unity scene.\",\"annotations\":{\"readOnlyHint\":true},\"inputSchema\":{\"type\":\"object\",\"properties\":{}}}," +
            "{\"name\":\"inspect_gameobject\",\"description\":\"Inspect transform and attached components of a GameObject.\",\"annotations\":{\"readOnlyHint\":true},\"inputSchema\":{\"type\":\"object\",\"properties\":{\"name\":{\"type\":\"string\"}}}}," +
            "{\"name\":\"read_cs_script\",\"description\":\"Read a C# script or file under Assets/.\",\"annotations\":{\"readOnlyHint\":true},\"inputSchema\":{\"type\":\"object\",\"properties\":{\"assetPath\":{\"type\":\"string\"}},\"required\":[\"assetPath\"]}}," +
            "{\"name\":\"create_gameobject\",\"description\":\"Create a new GameObject in the active Unity scene.\",\"annotations\":{\"readOnlyHint\":false},\"inputSchema\":{\"type\":\"object\",\"properties\":{\"name\":{\"type\":\"string\"}},\"required\":[\"name\"]}}," +
            "{\"name\":\"set_transform\",\"description\":\"Set position [x,y,z] on a GameObject.\",\"annotations\":{\"readOnlyHint\":false},\"inputSchema\":{\"type\":\"object\",\"properties\":{\"name\":{\"type\":\"string\"},\"position\":{\"type\":\"array\",\"items\":{\"type\":\"number\"}}},\"required\":[\"name\"]}}," +
            "{\"name\":\"write_cs_script\",\"description\":\"Create or overwrite a C# script under Assets/.\",\"annotations\":{\"readOnlyHint\":false,\"destructiveHint\":true},\"inputSchema\":{\"type\":\"object\",\"properties\":{\"assetPath\":{\"type\":\"string\"},\"content\":{\"type\":\"string\"}},\"required\":[\"assetPath\",\"content\"]}}" +
            "]";

        private static string Escape(string s) => (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n").Replace("\r", "\\r").Replace("\t", "\\t");
    }

    internal static class MiniJson
    {
        public static object Deserialize(string json)
        {
            if (string.IsNullOrEmpty(json)) return null;
            int idx = 0;
            return ParseValue(json, ref idx);
        }

        private static object ParseValue(string s, ref int i)
        {
            SkipWs(s, ref i);
            if (i >= s.Length) return null;
            char c = s[i];
            if (c == '{') return ParseObj(s, ref i);
            if (c == '[') return ParseArr(s, ref i);
            if (c == '"') return ParseStr(s, ref i);
            if (c == 't') { i += 4; return true; }
            if (c == 'f') { i += 5; return false; }
            if (c == 'n') { i += 4; return null; }
            int start = i;
            while (i < s.Length && "-0123456789.eE+".IndexOf(s[i]) >= 0) i++;
            double.TryParse(s.Substring(start, i - start), System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out double d);
            return d;
        }

        private static Dictionary<string, object> ParseObj(string s, ref int i)
        {
            var dict = new Dictionary<string, object>();
            i++;
            while (i < s.Length)
            {
                SkipWs(s, ref i);
                if (i < s.Length && s[i] == '}') { i++; break; }
                string key = ParseStr(s, ref i);
                SkipWs(s, ref i);
                if (i < s.Length && s[i] == ':') i++;
                dict[key] = ParseValue(s, ref i);
                SkipWs(s, ref i);
                if (i < s.Length && s[i] == ',') i++;
            }
            return dict;
        }

        private static List<object> ParseArr(string s, ref int i)
        {
            var list = new List<object>();
            i++;
            while (i < s.Length)
            {
                SkipWs(s, ref i);
                if (i < s.Length && s[i] == ']') { i++; break; }
                list.Add(ParseValue(s, ref i));
                SkipWs(s, ref i);
                if (i < s.Length && s[i] == ',') i++;
            }
            return list;
        }

        private static string ParseStr(string s, ref int i)
        {
            var sb = new StringBuilder();
            i++;
            while (i < s.Length)
            {
                char c = s[i++];
                if (c == '"') break;
                if (c == '\\' && i < s.Length)
                {
                    char n = s[i++];
                    if (n == 'n') sb.Append('\n');
                    else if (n == 'r') sb.Append('\r');
                    else if (n == 't') sb.Append('\t');
                    else sb.Append(n);
                }
                else sb.Append(c);
            }
            return sb.ToString();
        }

        private static void SkipWs(string s, ref int i) { while (i < s.Length && char.IsWhiteSpace(s[i])) i++; }

        public static string Serialize(object obj)
        {
            if (obj == null) return "null";
            if (obj is string str) return "\"" + str.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n").Replace("\r", "\\r") + "\"";
            if (obj is bool b) return b ? "true" : "false";
            if (obj is Dictionary<string, object> dict)
            {
                var parts = new List<string>();
                foreach (var kv in dict) parts.Add(Serialize(kv.Key) + ":" + Serialize(kv.Value));
                return "{" + string.Join(",", parts) + "}";
            }
            if (obj is System.Collections.IEnumerable arr)
            {
                var parts = new List<string>();
                foreach (var item in arr) parts.Add(Serialize(item));
                return "[" + string.Join(",", parts) + "]";
            }
            return Convert.ToString(obj, System.Globalization.CultureInfo.InvariantCulture);
        }
    }
}
"#;

const UNREAL_BRIDGE_PY: &str = r#"# G AI Studio MCP Bridge for Unreal Engine 5 (Python Editor Script Plugin)
# Save as <UnrealProject>/Content/Python/init_unreal.py and enable the "Python Editor Script Plugin".

import json
import os
import queue
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import unreal

PORT = 6507
_task_queue = queue.Queue()
_tick_handle = None

TOOLS = [
    {
        "name": "list_outliner_actors",
        "description": "List actors in the current Unreal Engine Editor level.",
        "annotations": {"readOnlyHint": True, "destructiveHint": False},
        "inputSchema": {"type": "object", "properties": {"limit": {"type": "integer"}}},
    },
    {
        "name": "get_actor_details",
        "description": "Inspect location, rotation, scale, and class of an Actor by label.",
        "annotations": {"readOnlyHint": True, "destructiveHint": False},
        "inputSchema": {
            "type": "object",
            "properties": {"actorLabel": {"type": "string"}},
            "required": ["actorLabel"],
        },
    },
    {
        "name": "read_project_file",
        "description": "Read a text/Python/C++ source file inside the Unreal project folder.",
        "annotations": {"readOnlyHint": True, "destructiveHint": False},
        "inputSchema": {
            "type": "object",
            "properties": {"relativePath": {"type": "string"}},
            "required": ["relativePath"],
        },
    },
    {
        "name": "spawn_actor",
        "description": "Spawn a basic Actor class at [x, y, z] in the current level.",
        "annotations": {"readOnlyHint": False, "destructiveHint": false},
        "inputSchema": {
            "type": "object",
            "properties": {
                "className": {"type": "string", "description": "e.g. StaticMeshActor, PointLight, CameraActor"},
                "label": {"type": "string"},
                "location": {"type": "array", "items": {"type": "number"}},
            },
            "required": ["className"],
        },
    },
    {
        "name": "set_actor_transform",
        "description": "Update an Actor's world location [x, y, z] with Undo transaction support.",
        "annotations": {"readOnlyHint": False, "destructiveHint": false},
        "inputSchema": {
            "type": "object",
            "properties": {
                "actorLabel": {"type": "string"},
                "location": {"type": "array", "items": {"type": "number"}},
            },
            "required": ["actorLabel", "location"],
        },
    },
    {
        "name": "run_editor_python",
        "description": "Execute a Python snippet inside Unreal Editor (approval gated).",
        "annotations": {"readOnlyHint": False, "destructiveHint": True},
        "inputSchema": {
            "type": "object",
            "properties": {"code": {"type": "string"}},
            "required": ["code"],
        },
    },
]

def _run_tool(name, args):
    sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    if name == "list_outliner_actors":
        limit = int(args.get("limit", 100))
        actors = sub.get_all_level_actors()[:limit]
        data = [{"label": a.get_actor_label(), "class": a.get_class().get_name()} for a in actors]
        return False, json.dumps(data)
    if name == "get_actor_details":
        target = args.get("actorLabel", "")
        for a in sub.get_all_level_actors():
            if a.get_actor_label() == target:
                loc = a.get_actor_location()
                rot = a.get_actor_rotation()
                return False, json.dumps({
                    "label": a.get_actor_label(),
                    "class": a.get_class().get_name(),
                    "location": [loc.x, loc.y, loc.z],
                    "rotation": [rot.roll, rot.pitch, rot.yaw],
                })
        return True, f"Actor not found: {target}"
    if name == "read_project_file":
        proj_dir = unreal.Paths.project_dir()
        rel = str(args.get("relativePath", "")).lstrip("/\\")
        full = os.path.abspath(os.path.join(proj_dir, rel))
        if not full.startswith(os.path.abspath(proj_dir)) or not os.path.isfile(full):
            return True, f"File not found inside project: {rel}"
        with open(full, "r", encoding="utf-8", errors="replace") as f:
            return False, f.read()
    if name == "spawn_actor":
        cls_name = args.get("className", "StaticMeshActor")
        cls = getattr(unreal, cls_name, None)
        if cls is None:
            return True, f"Unknown Unreal class: {cls_name}"
        loc_arr = args.get("location") or [0.0, 0.0, 0.0]
        loc = unreal.Vector(float(loc_arr[0]), float(loc_arr[1]), float(loc_arr[2]))
        with unreal.ScopedEditorTransaction("G AI Studio Spawn Actor"):
            actor = sub.spawn_actor_from_class(cls, loc)
            if args.get("label") and actor:
                actor.set_actor_label(str(args["label"]))
        return False, f"Spawned {actor.get_actor_label()}"
    if name == "set_actor_transform":
        target = args.get("actorLabel", "")
        loc_arr = args.get("location") or [0.0, 0.0, 0.0]
        for a in sub.get_all_level_actors():
            if a.get_actor_label() == target:
                with unreal.ScopedEditorTransaction("G AI Studio Move Actor"):
                    a.set_actor_location(unreal.Vector(float(loc_arr[0]), float(loc_arr[1]), float(loc_arr[2])), False, False)
                return False, f"Updated transform on {target}"
        return True, f"Actor not found: {target}"
    if name == "run_editor_python":
        ns = {"unreal": unreal}
        exec(str(args.get("code", "")), ns)
        return False, "Executed Unreal Editor Python script."
    return True, f"Unknown tool: {name}"

def _on_slate_tick(_delta):
    while not _task_queue.empty():
        fn, ev, box = _task_queue.get()
        try:
            box["result"] = fn()
        except Exception as exc:
            box["error"] = str(exc)
        finally:
            ev.set()

class _Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        req = json.loads(self.rfile.read(length).decode("utf-8"))
        req_id = req.get("id")
        method = req.get("method", "")
        if method == "initialize":
            resp = {"jsonrpc": "2.0", "id": req_id, "result": {"protocolVersion": "2024-11-05", "capabilities": {"tools": {}}, "serverInfo": {"name": "Unreal Engine 5 Bridge", "version": "1.0.0"}}}
        elif method == "notifications/initialized":
            resp = {"jsonrpc": "2.0", "id": req_id, "result": {}}
        elif method == "tools/list":
            resp = {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
        elif method == "tools/call":
            params = req.get("params") or {}
            ev = threading.Event()
            box = {}
            _task_queue.put((lambda: _run_tool(params.get("name", ""), params.get("arguments") or {}), ev, box))
            ev.wait(timeout=15)
            if "error" in box:
                is_err, text = True, box["error"]
            else:
                is_err, text = box.get("result", (True, "Unreal Editor timed out."))
            resp = {"jsonrpc": "2.0", "id": req_id, "result": {"isError": is_err, "content": [{"type": "text", "text": text}]}}
        else:
            resp = {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Method not found: {method}"}}
        raw = json.dumps(resp).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

def start():
    global _tick_handle
    if _tick_handle is None:
        _tick_handle = unreal.register_slate_post_tick_callback(_on_slate_tick)
        srv = ThreadingHTTPServer(("127.0.0.1", PORT), _Handler)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        unreal.log(f"[G AI Studio MCP] Unreal Python bridge listening on http://127.0.0.1:{PORT}/mcp")

start()
"#;

fn default_roblox_plugins_dir() -> String {
    if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
        return PathBuf::from(local_app)
            .join("Roblox")
            .join("Plugins")
            .to_string_lossy()
            .to_string();
    }
    "%LOCALAPPDATA%\\Roblox\\Plugins".to_string()
}

pub fn get_builtin_bridge_templates() -> Vec<BridgeTemplate> {
    vec![
        BridgeTemplate {
            preset_kind: "roblox".to_string(),
            engine_name: "Roblox Studio".to_string(),
            default_port: 44755,
            install_hint: "Export into your Roblox Plugins folder, enable HTTP Requests in Game Settings -> Security, and enable this server in Plugins & MCP so G AI Studio listens on port 44755.".to_string(),
            suggested_target_dir: default_roblox_plugins_dir(),
            has_overrides: false,
            files: vec![BridgeFile {
                relative_path: "GAIStudioMCP.server.lua".to_string(),
                content: ROBLOX_PLUGIN_LUA.to_string(),
                is_overridden: false,
            }],
        },
        BridgeTemplate {
            preset_kind: "godot".to_string(),
            engine_name: "Godot 4".to_string(),
            default_port: 6505,
            install_hint: "Export into your Godot 4 project root (creates addons/g_ai_studio_mcp/), then enable \"G AI Studio MCP\" under Project -> Project Settings -> Plugins.".to_string(),
            suggested_target_dir: String::new(),
            has_overrides: false,
            files: vec![
                BridgeFile {
                    relative_path: "addons/g_ai_studio_mcp/plugin.cfg".to_string(),
                    content: GODOT_PLUGIN_CFG.to_string(),
                    is_overridden: false,
                },
                BridgeFile {
                    relative_path: "addons/g_ai_studio_mcp/plugin.gd".to_string(),
                    content: GODOT_PLUGIN_GD.to_string(),
                    is_overridden: false,
                },
            ],
        },
        BridgeTemplate {
            preset_kind: "unity".to_string(),
            engine_name: "Unity Editor".to_string(),
            default_port: 6506,
            install_hint: "Export into your Unity project root (creates Assets/Editor/GAIStudioMcpBridge.cs). Unity compiles and starts the bridge automatically on port 6506.".to_string(),
            suggested_target_dir: String::new(),
            has_overrides: false,
            files: vec![BridgeFile {
                relative_path: "Assets/Editor/GAIStudioMcpBridge.cs".to_string(),
                content: UNITY_BRIDGE_CS.to_string(),
                is_overridden: false,
            }],
        },
        BridgeTemplate {
            preset_kind: "unreal".to_string(),
            engine_name: "Unreal Engine 5".to_string(),
            default_port: 6507,
            install_hint: "Export into your Unreal project root (creates Content/Python/init_unreal.py), enable \"Python Editor Script Plugin\", and restart Unreal Editor.".to_string(),
            suggested_target_dir: String::new(),
            has_overrides: false,
            files: vec![BridgeFile {
                relative_path: "Content/Python/init_unreal.py".to_string(),
                content: UNREAL_BRIDGE_PY.to_string(),
                is_overridden: false,
            }],
        },
    ]
}

fn apply_overrides(
    mut templates: Vec<BridgeTemplate>,
    overrides: &HashMap<String, HashMap<String, String>>,
) -> Vec<BridgeTemplate> {
    for tpl in &mut templates {
        if let Some(file_map) = overrides.get(&tpl.preset_kind) {
            for file in &mut tpl.files {
                if let Some(custom) = file_map.get(&file.relative_path) {
                    file.content = custom.clone();
                    file.is_overridden = true;
                    tpl.has_overrides = true;
                }
            }
        }
    }
    templates
}

pub fn get_bridge_templates(app: &AppHandle) -> Vec<BridgeTemplate> {
    let overrides = storage::load_bridge_overrides(app);
    apply_overrides(get_builtin_bridge_templates(), &overrides)
}

pub fn save_bridge_template_override(
    app: &AppHandle,
    preset_kind: &str,
    relative_path: &str,
    content: &str,
) -> Result<BridgeTemplate, String> {
    let builtins = get_builtin_bridge_templates();
    let target_tpl = builtins
        .iter()
        .find(|t| t.preset_kind == preset_kind)
        .ok_or_else(|| format!("Unknown engine preset '{preset_kind}'."))?;

    let builtin_file = target_tpl
        .files
        .iter()
        .find(|f| f.relative_path == relative_path)
        .ok_or_else(|| format!("Unknown bridge file '{relative_path}' for '{preset_kind}'."))?;

    let mut overrides = storage::load_bridge_overrides(app);
    if content == builtin_file.content {
        if let Some(map) = overrides.get_mut(preset_kind) {
            map.remove(relative_path);
            if map.is_empty() {
                overrides.remove(preset_kind);
            }
        }
    } else {
        overrides
            .entry(preset_kind.to_string())
            .or_default()
            .insert(relative_path.to_string(), content.to_string());
    }

    storage::save_bridge_overrides(app, &overrides)?;

    get_bridge_templates(app)
        .into_iter()
        .find(|t| t.preset_kind == preset_kind)
        .ok_or_else(|| format!("Unknown engine preset '{preset_kind}'."))
}

pub fn reset_bridge_template_override(
    app: &AppHandle,
    preset_kind: &str,
    relative_path: Option<&str>,
) -> Result<BridgeTemplate, String> {
    let builtins = get_builtin_bridge_templates();
    if !builtins.iter().any(|t| t.preset_kind == preset_kind) {
        return Err(format!("Unknown engine preset '{preset_kind}'."));
    }

    let mut overrides = storage::load_bridge_overrides(app);
    match relative_path {
        Some(rel) => {
            if let Some(map) = overrides.get_mut(preset_kind) {
                map.remove(rel);
                if map.is_empty() {
                    overrides.remove(preset_kind);
                }
            }
        }
        None => {
            overrides.remove(preset_kind);
        }
    }

    storage::save_bridge_overrides(app, &overrides)?;

    get_bridge_templates(app)
        .into_iter()
        .find(|t| t.preset_kind == preset_kind)
        .ok_or_else(|| format!("Unknown engine preset '{preset_kind}'."))
}

/// Strip comments and quoted strings for lightweight delimiter sanity checking.
fn strip_code_literals(source: &str, ext: &str) -> String {
    let bytes = source.as_bytes();
    let len = bytes.len();
    let mut out = String::with_capacity(len);
    let mut i = 0;

    let supports_hash_comment = matches!(ext, "py" | "gd");
    let supports_slash_comment = matches!(ext, "cs");
    let supports_lua_comment = ext == "lua";

    while i < len {
        let b = bytes[i];

        // Triple-quoted Python strings
        if ext == "py" && i + 2 < len && ((b == b'"' && bytes[i + 1] == b'"' && bytes[i + 2] == b'"')
            || (b == b'\'' && bytes[i + 1] == b'\'' && bytes[i + 2] == b'\''))
        {
            let q = b;
            i += 3;
            while i + 2 < len && !(bytes[i] == q && bytes[i + 1] == q && bytes[i + 2] == q) {
                if bytes[i] == b'\n' {
                    out.push('\n');
                }
                i += 1;
            }
            i = (i + 3).min(len);
            out.push(' ');
            continue;
        }

        // Line comments
        if (supports_hash_comment && b == b'#')
            || (supports_slash_comment && i + 1 < len && b == b'/' && bytes[i + 1] == b'/')
            || (supports_lua_comment && i + 1 < len && b == b'-' && bytes[i + 1] == b'-')
        {
            // Check Lua block comment --[[ ... ]]
            if supports_lua_comment && i + 3 < len && bytes[i + 2] == b'[' && bytes[i + 3] == b'[' {
                i += 4;
                while i + 1 < len && !(bytes[i] == b']' && bytes[i + 1] == b']') {
                    if bytes[i] == b'\n' {
                        out.push('\n');
                    }
                    i += 1;
                }
                i = (i + 2).min(len);
                out.push(' ');
                continue;
            }
            while i < len && bytes[i] != b'\n' {
                i += 1;
            }
            continue;
        }

        // C# block comments /* ... */
        if supports_slash_comment && i + 1 < len && b == b'/' && bytes[i + 1] == b'*' {
            i += 2;
            while i + 1 < len && !(bytes[i] == b'*' && bytes[i + 1] == b'/') {
                if bytes[i] == b'\n' {
                    out.push('\n');
                }
                i += 1;
            }
            i = (i + 2).min(len);
            out.push(' ');
            continue;
        }

        // Quoted strings ("..." or '...')
        if b == b'"' || b == b'\'' {
            let quote = b;
            i += 1;
            while i < len {
                if bytes[i] == b'\\' && i + 1 < len {
                    i += 2;
                    continue;
                }
                if bytes[i] == quote || bytes[i] == b'\n' {
                    i += 1;
                    break;
                }
                i += 1;
            }
            out.push(' ');
            continue;
        }

        // Preserve ASCII / UTF-8 safely
        if let Some(ch) = source[i..].chars().next() {
            out.push(ch);
            i += ch.len_utf8();
        } else {
            break;
        }
    }

    out
}

fn check_balanced_delimiters(stripped: &str, rel_path: &str, errors: &mut Vec<String>) {
    let mut stack: Vec<(char, usize)> = Vec::new();
    for (line_idx, line) in stripped.lines().enumerate() {
        let line_no = line_idx + 1;
        for ch in line.chars() {
            match ch {
                '(' | '[' | '{' => stack.push((ch, line_no)),
                ')' | ']' | '}' => {
                    let expected = match ch {
                        ')' => '(',
                        ']' => '[',
                        '}' => '{',
                        _ => unreachable!(),
                    };
                    match stack.pop() {
                        Some((open, _)) if open == expected => {}
                        Some((open, open_line)) => {
                            errors.push(format!(
                                "{rel_path}: line {line_no}: mismatched '{ch}' (expected closing for '{open}' from line {open_line})."
                            ));
                            return;
                        }
                        None => {
                            errors.push(format!(
                                "{rel_path}: line {line_no}: unexpected closing '{ch}'."
                            ));
                            return;
                        }
                    }
                }
                _ => {}
            }
        }
    }
    if let Some((open, line_no)) = stack.pop() {
        errors.push(format!(
            "{rel_path}: line {line_no}: unclosed '{open}'."
        ));
    }
}

pub fn validate_bridge_files(files: &[BridgeFile]) -> BridgeValidationResult {
    let mut errors = Vec::new();
    let mut warnings = Vec::new();

    for file in files {
        let rel = &file.relative_path;
        let trimmed = file.content.trim();
        if trimmed.is_empty() {
            errors.push(format!("{rel}: file content cannot be empty."));
            continue;
        }

        let ext = Path::new(rel)
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();

        if ext == "cfg" {
            if !trimmed.contains("[plugin]") {
                errors.push(format!("{rel}: missing [plugin] section header."));
            }
            if !trimmed.lines().any(|l| l.contains('=')) {
                warnings.push(format!("{rel}: no key=value entries found."));
            }
            continue;
        }

        let stripped = strip_code_literals(&file.content, &ext);
        check_balanced_delimiters(&stripped, rel, &mut errors);

        match ext.as_str() {
            "lua" => {
                if !stripped.contains("local ") && !stripped.contains("function") {
                    warnings.push(format!("{rel}: no Luau declarations or functions found."));
                }
                let words: Vec<&str> = stripped
                    .split(|c: char| !c.is_alphanumeric() && c != '_')
                    .filter(|w| !w.is_empty())
                    .collect();
                let funcs = words.iter().filter(|w| **w == "function").count();
                let thens = words.iter().filter(|w| **w == "then").count();
                let elseifs = words.iter().filter(|w| **w == "elseif").count();
                let dos = words.iter().filter(|w| **w == "do").count();
                let ends = words.iter().filter(|w| **w == "end").count();
                let openers = funcs + thens.saturating_sub(elseifs) + dos;
                if openers != ends {
                    errors.push(format!(
                        "{rel}: unbalanced Luau blocks ({openers} block openers vs {ends} 'end' keywords)."
                    ));
                }
            }
            "gd" => {
                if !stripped.contains("extends ") {
                    warnings.push(format!("{rel}: missing 'extends' class declaration."));
                }
            }
            "cs" => {
                if !stripped.contains("class ") {
                    errors.push(format!("{rel}: missing C# 'class' declaration."));
                }
            }
            "py" => {
                if !stripped.contains("def ") && !stripped.contains("class ") {
                    warnings.push(format!("{rel}: no Python function or class definitions found."));
                }
            }
            _ => {}
        }
    }

    BridgeValidationResult {
        valid: errors.is_empty(),
        errors,
        warnings,
    }
}

fn safe_join_relative(base: &Path, rel: &str) -> Result<PathBuf, String> {
    let mut joined = base.to_path_buf();
    for comp in Path::new(rel).components() {
        match comp {
            Component::Normal(seg) => joined.push(seg),
            _ => return Err(format!("Unsafe relative path segment in '{rel}'.")),
        }
    }
    Ok(joined)
}

pub fn export_bridge_files(
    app: &AppHandle,
    preset_kind: &str,
    target_dir: &str,
    open_folder: bool,
) -> Result<BridgeExportResult, String> {
    let trimmed = target_dir.trim();
    if trimmed.is_empty() {
        return Err("Enter the target project or plugins folder path.".to_string());
    }

    let template = get_bridge_templates(app)
        .into_iter()
        .find(|t| t.preset_kind == preset_kind)
        .ok_or_else(|| format!("Unknown engine preset '{preset_kind}'."))?;

    let total = template.files.len();
    for (idx, file) in template.files.iter().enumerate() {
        let _ = app.emit(
            "bridge:export-progress",
            BridgeExportProgressEvent {
                preset_kind: preset_kind.to_string(),
                relative_path: file.relative_path.clone(),
                index: idx,
                total,
                status: "validating".to_string(),
                message: None,
            },
        );
    }

    let validation = validate_bridge_files(&template.files);
    if !validation.valid {
        let msg = validation.errors.join(" ");
        let _ = app.emit(
            "bridge:export-progress",
            BridgeExportProgressEvent {
                preset_kind: preset_kind.to_string(),
                relative_path: String::new(),
                index: 0,
                total,
                status: "error".to_string(),
                message: Some(msg.clone()),
            },
        );
        return Err(format!("Bridge template validation failed: {msg}"));
    }

    let base = PathBuf::from(trimmed);
    fs::create_dir_all(&base)
        .map_err(|e| format!("Failed to access target directory '{trimmed}': {e}"))?;

    let mut written = Vec::new();
    for (idx, file) in template.files.iter().enumerate() {
        let _ = app.emit(
            "bridge:export-progress",
            BridgeExportProgressEvent {
                preset_kind: preset_kind.to_string(),
                relative_path: file.relative_path.clone(),
                index: idx,
                total,
                status: "writing".to_string(),
                message: None,
            },
        );
        let dest = safe_join_relative(&base, &file.relative_path)?;
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create bridge subfolder: {e}"))?;
        }
        fs::write(&dest, &file.content)
            .map_err(|e| format!("Failed to write '{}': {e}", dest.display()))?;
        written.push(dest.to_string_lossy().to_string());
        let _ = app.emit(
            "bridge:export-progress",
            BridgeExportProgressEvent {
                preset_kind: preset_kind.to_string(),
                relative_path: file.relative_path.clone(),
                index: idx + 1,
                total,
                status: "done".to_string(),
                message: None,
            },
        );
    }

    let opened_folder = if open_folder {
        app.opener()
            .open_path(base.to_string_lossy().to_string(), None::<&str>)
            .is_ok()
    } else {
        false
    };

    Ok(BridgeExportResult {
        written,
        validation,
        opened_folder,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_builtin_bridge_templates_pass_syntax_validation() {
        for tpl in get_builtin_bridge_templates() {
            let res = validate_bridge_files(&tpl.files);
            assert!(
                res.valid && res.errors.is_empty() && res.warnings.is_empty(),
                "Template '{}' failed validation: errors={:?}, warnings={:?}",
                tpl.preset_kind,
                res.errors,
                res.warnings
            );
        }
    }

    #[test]
    fn validation_catches_unbalanced_braces_and_lua_blocks() {
        let bad_lua = BridgeFile {
            relative_path: "broken.lua".to_string(),
            content: "local function foo()\n  if true then\n    print('hi')\nend\n".to_string(),
            is_overridden: true,
        };
        let lua_res = validate_bridge_files(&[bad_lua]);
        assert!(!lua_res.valid);
        assert!(!lua_res.errors.is_empty());

        let bad_cs = BridgeFile {
            relative_path: "Broken.cs".to_string(),
            content: "public class Broken { void Run() { }".to_string(),
            is_overridden: true,
        };
        let cs_res = validate_bridge_files(&[bad_cs]);
        assert!(!cs_res.valid);
    }
}
