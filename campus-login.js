// 校园网自动登录
// 触发：network-changed（连上 WiFi/网络变化时检查一次）或手动。已在线不重复登录；连不上认证服务器（数据流量等）静默跳过。无定时任务。
(function () {
  var HOST = "10.2.255.26";
  var args = (typeof $argument === "object" && $argument) ? $argument : {};
  var phone = String(args.phone || "").trim();
  var password = String(args.password || "");
  var carrier = String(args.carrier || "").trim();
  var notifySuccess = args.notifySuccess !== false;
  var done = false;
  function finish() { if (!done) { done = true; $done(); } }
  function notify(title, body) {
    try { $notification.post("校园网自动登录", title, body || ""); } catch (e) {}
  }
  function log(s) { try { console.log("[campus-login] " + s); } catch (e) {} }

  if (!phone || !password || !carrier) { log("手机号/密码/运营商未填全，跳过"); return finish(); }

  // 节流：20 秒内只跑一次（网络变化可能连续触发多次）
  var now = Date.now();
  var last = 0;
  try { last = parseInt($persistentStore.read("campus_login_last") || "0", 10) || 0; } catch (e) {}
  if (now - last < 20000) { log("节流跳过"); return finish(); }
  try { $persistentStore.write(String(now), "campus_login_last"); } catch (e) {}

  function get(url, cb) {
    $httpClient.get({ url: url, timeout: 5, headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15" } },
      function (err, resp, data) { cb(err, resp, data || ""); });
  }
  function parseJsonp(text) {
    var m = String(text).match(/^[^(]*\(([\s\S]*)\)\s*;?\s*$/);
    try { return JSON.parse(m ? m[1] : text); } catch (e) { return null; }
  }
  function account() { return carrier ? phone + "@" + carrier : phone; }

  var loginUrls = [
    "http://" + HOST + ":801/eportal/portal/login?callback=dr1003&login_method=1" +
      "&user_account=" + encodeURIComponent(",0," + account()) +
      "&user_password=" + encodeURIComponent(password) +
      "&wlan_user_ip=&wlan_user_ipv6=&wlan_user_mac=000000000000&wlan_ac_ip=&wlan_ac_name=" +
      "&jsVersion=4.1.3&terminal_type=1&lang=zh-cn&v=" + Math.floor(Math.random() * 9000 + 1000),
    "http://" + HOST + ":801/eportal/?c=Portal&a=login&callback=dr1003&login_method=1" +
      "&user_account=" + encodeURIComponent(account()) +
      "&user_password=" + encodeURIComponent(password) +
      "&wlan_user_ip=&wlan_user_mac=000000000000&wlan_ac_ip=&wlan_ac_name=&jsVersion=3.3.3"
  ];

  function tryLogin(i, lastMsg) {
    if (i >= loginUrls.length) {
      notify("登录失败", lastMsg || "两种接口都未成功，请手动认证一次并把返回发我");
      return finish();
    }
    get(loginUrls[i], function (err, resp, data) {
      if (err) { log("接口" + (i + 1) + "请求失败: " + err); return tryLogin(i + 1, "连不上认证服务器"); }
      var j = parseJsonp(data);
      log("接口" + (i + 1) + "返回: " + String(data).slice(0, 200));
      if (j && (j.result === 1 || j.result === "1")) {
        if (notifySuccess) notify("登录成功", account());
        return finish();
      }
      if (j && (j.ret_code === 2 || j.ret_code === "2")) { log("已在线"); return finish(); }
      var msg = (j && (j.msg || j.message)) ? String(j.msg || j.message) : ("返回无法识别: " + String(data).slice(0, 80));
      tryLogin(i + 1, msg);
    });
  }

  // 先查在线状态；连不上（不在校园网）直接静默结束
  get("http://" + HOST + "/drcom/chkstatus?callback=dr1002", function (err, resp, data) {
    if (err) { log("不在校园网，跳过"); return finish(); }
    var j = parseJsonp(data);
    if (j && (j.result === 1 || j.result === "1" || j.uid)) { log("已在线: " + (j.uid || "")); return finish(); }
    tryLogin(0, "");
  });
})();
