/**
 * 班级积分大师 · 云端同步服务
 * Cloudflare Worker + KV
 *  - 登录 / 注册（首位注册的老师自动成为管理员）
 *  - 电脑端与手机端共用班级数据（加减分、记录、排行榜）
 *  - 删除随机点名记录校验当前登录老师自己的登录密码
 *  - 养宠物：领养 / 喂食（加分）/ 伤心（扣分）/ 抚摸 / 生病 / 死亡 / 3 天冷却
 */
const MOBILE_HTML = "<!DOCTYPE html>\n<html lang=\"zh-CN\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover\">\n<meta name=\"theme-color\" content=\"#7C3AED\">\n<meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n<title>班级积分大师 · 手机版</title>\n<style>\n:root{\n  --purple:#7C3AED; --purple-deep:#4C1D95; --purple-light:#A855F7; --purple-soft:#F3EDFF;\n  --bg:#F7F3FD; --card:#FFFFFF; --text:#2B2140; --muted:#7A7191; --line:#EDE7F7;\n  --green:#16A34A; --red:#DC2626; --yellow:#F6C453;\n  --safe-b:env(safe-area-inset-bottom,0px);\n}\n*{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent}\nhtml,body{height:100%}\nbody{font-family:-apple-system,\"PingFang SC\",\"Microsoft YaHei\",sans-serif;background:var(--bg);color:var(--text);overflow-x:hidden}\nbutton,input,select{font-family:inherit}\nbutton{border:0;background:none;color:inherit;cursor:pointer}\n.hide{display:none!important}\n/* ---------- 登录 ---------- */\n.auth{min-height:100dvh;display:flex;flex-direction:column;justify-content:center;padding:28px 22px calc(28px + var(--safe-b));background:var(--purple-deep)}\n.auth-logo{width:74px;height:74px;border-radius:22px;background:var(--yellow);color:var(--purple-deep);display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:900;margin:0 auto 18px;box-shadow:0 10px 30px rgba(0,0,0,.18)}\n.auth h1{color:#fff;text-align:center;font-size:22px;letter-spacing:.04em}\n.auth p.sub{color:#C9B8EE;text-align:center;font-size:12px;margin-top:8px}\n.auth-card{background:#fff;border-radius:22px;padding:20px 18px;margin-top:24px;box-shadow:0 18px 50px rgba(0,0,0,.22)}\n.tabs{display:flex;background:var(--purple-soft);border-radius:12px;padding:4px;margin-bottom:16px}\n.tabs button{flex:1;height:38px;border-radius:9px;font-size:14px;font-weight:700;color:var(--muted)}\n.tabs button.on{background:#fff;color:var(--purple);box-shadow:0 2px 8px rgba(76,29,149,.1)}\n.field{margin-bottom:12px}\n.field label{display:block;font-size:12px;color:var(--muted);margin-bottom:6px;font-weight:600}\n.field input{width:100%;height:46px;border:1px solid var(--line);background:#FBF9FE;border-radius:12px;padding:0 13px;font-size:16px;color:var(--text);outline:none}\n.field input:focus{border-color:var(--purple-light);background:#fff}\n.btn-main{width:100%;height:48px;border-radius:13px;background:var(--purple);color:#fff;font-size:16px;font-weight:800;letter-spacing:.03em}\n.btn-main:active{transform:scale(.985)}\n.btn-main[disabled]{opacity:.55}\n.auth-foot{text-align:center;color:#B9A8DE;font-size:11px;margin-top:18px;line-height:1.6}\n/* ---------- 主界面 ---------- */\n.app{min-height:100dvh;padding-bottom:calc(96px + var(--safe-b))}\n.top{background:var(--purple-deep);color:#fff;padding:calc(16px + env(safe-area-inset-top,0px)) 18px 22px;border-radius:0 0 26px 26px}\n.top-row{display:flex;align-items:center;justify-content:space-between;gap:10px}\n.brand{display:flex;align-items:center;gap:10px;min-width:0}\n.brand-badge{width:38px;height:38px;border-radius:12px;background:var(--yellow);color:var(--purple-deep);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;flex:none}\n.brand b{font-size:16px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.brand small{font-size:10px;color:#C9B8EE;display:flex;align-items:center;gap:4px}\n.dot{width:6px;height:6px;border-radius:50%;background:#4ADE80;display:inline-block}\n.dot.off{background:#F87171}\n.user-chip{height:32px;border-radius:16px;background:rgba(255,255,255,.14);color:#fff;font-size:12px;padding:0 11px;display:flex;align-items:center;gap:6px;flex:none}\n.stats{display:flex;gap:10px;margin-top:18px}\n.stat{flex:1;background:rgba(255,255,255,.1);border-radius:14px;padding:11px 13px}\n.stat b{font-size:24px;font-weight:900;display:block;line-height:1.1}\n.stat span{font-size:10px;color:#C9B8EE}\n.stu-head{display:flex;align-items:center;justify-content:space-between;padding:16px 18px 8px}\n.stu-head h2{font-size:15px}\n.stu-head small{font-size:11px;color:var(--muted)}\n.students{padding:0 14px;display:flex;flex-direction:column;gap:8px}\n.stu{background:var(--card);border-radius:15px;padding:11px 12px;display:flex;align-items:center;gap:10px;box-shadow:0 2px 10px rgba(76,29,149,.05)}\n.avatar{width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:16px;flex:none;overflow:hidden}\n.avatar img{width:100%;height:100%;object-fit:cover;display:block;border-radius:inherit}\n.stu-info{flex:1;min-width:0}\n.stu-info b{display:flex;align-items:center;flex-wrap:wrap;row-gap:3px;font-size:15px;white-space:normal;overflow:visible}\n.stu-info b .stu-nm{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:0 1 auto;font-size:15px;font-weight:800;color:var(--text)}\n.stu-info b .nick-tag{flex:none}\n.stu-info span{font-size:10px;color:var(--muted)}\n.nick-tag{display:inline-block;font-style:normal;font-size:10px;font-weight:700;line-height:1.5;color:var(--purple);background:var(--purple-soft);border-radius:6px;padding:0 5px;margin-left:4px;vertical-align:1px;max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.rank-nick{display:inline-block;font-style:normal;font-size:10px;font-weight:700;color:var(--purple);background:var(--purple-soft);border-radius:6px;padding:0 5px;margin-left:4px;vertical-align:1px;max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.score{font-size:19px;font-weight:900;min-width:48px;text-align:right;font-variant-numeric:tabular-nums}\n.score.pos{color:var(--green)}.score.neg{color:var(--red)}.score.zero{color:var(--muted)}\n.ops{display:flex;gap:6px;margin-left:2px}\n.ops button{width:38px;height:38px;border-radius:11px;font-size:19px;font-weight:900;display:flex;align-items:center;justify-content:center}\n.op-add{background:#EAF8EF;color:var(--green)}\n.op-sub{background:#FDECEC;color:var(--red)}\n.ops button:active{transform:scale(.92)}\n.empty{text-align:center;color:var(--muted);font-size:13px;padding:48px 20px;line-height:1.8}\n/* ---------- 悬浮菜单 ---------- */\n.fab-wrap{position:fixed;right:18px;bottom:calc(20px + var(--safe-b));z-index:60;display:flex;flex-direction:column;align-items:flex-end;gap:10px}\n.fab-items{display:flex;flex-direction:column;align-items:flex-end;gap:9px;pointer-events:none}\n.fab-items.show{pointer-events:auto}\n.fab-item{display:flex;align-items:center;gap:9px;opacity:0;transform:translateY(10px) scale(.9);transition:.18s;pointer-events:none}\n.fab-items.show .fab-item{opacity:1;transform:none;pointer-events:auto}\n.fab-item span{background:#2B2140;color:#fff;font-size:12px;font-weight:600;padding:7px 11px;border-radius:9px;box-shadow:0 4px 14px rgba(0,0,0,.18);white-space:nowrap}\n.fab-item i{width:46px;height:46px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 6px 18px rgba(76,29,149,.2);font-style:normal;font-size:20px;color:var(--purple-deep)}\n.fab{width:60px;height:60px;border-radius:50%;background:var(--purple);color:#fff;font-size:28px;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 26px rgba(124,58,237,.4);transition:.2s}\n.fab.open{transform:rotate(45deg);background:var(--purple-deep)}\n/* ---------- 底部面板 ---------- */\n.mask{position:fixed;inset:0;background:rgba(28,17,48,.45);z-index:70;opacity:0;pointer-events:none;transition:.2s}\n.mask.show{opacity:1;pointer-events:auto}\n.sheet{position:fixed;left:0;right:0;bottom:0;z-index:80;background:var(--bg);border-radius:22px 22px 0 0;max-height:82dvh;transform:translateY(104%);transition:transform .26s cubic-bezier(.32,.72,0,1);display:flex;flex-direction:column;padding-bottom:var(--safe-b)}\n.sheet.show{transform:none}\n.sheet-grip{width:38px;height:4px;border-radius:2px;background:#D8CFE8;margin:9px auto 2px;flex:none}\n.sheet-head{display:flex;align-items:center;justify-content:space-between;padding:10px 18px 8px;flex:none}\n.sheet-head h3{font-size:16px}\n.sheet-head button{width:32px;height:32px;border-radius:50%;background:#fff;font-size:16px;color:var(--muted)}\n.sheet-body{overflow-y:auto;padding:4px 14px 22px;-webkit-overflow-scrolling:touch}\n/* 首字母筛选 */\n.filters{display:flex;gap:6px;overflow-x:auto;padding:6px 2px 10px;scrollbar-width:none}\n.filters::-webkit-scrollbar{display:none}\n.chip{flex:none;min-width:32px;height:32px;padding:0 9px;border-radius:9px;background:#fff;color:var(--muted);font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center;border:1px solid var(--line)}\n.chip.on{background:var(--purple);border-color:var(--purple);color:#fff}\n/* 记录 */\n.rec{background:#fff;border-radius:13px;padding:10px 12px;display:flex;align-items:center;gap:9px;margin-bottom:7px}\n.rec-tag{font-size:9px;font-weight:800;color:var(--purple);background:var(--purple-soft);border-radius:5px;padding:2px 5px;flex:none}\n.rec-main{flex:1;min-width:0}\n.rec-main b{font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.rec-main span{font-size:10px;color:var(--muted)}\n.rec-delta{font-size:14px;font-weight:900;font-variant-numeric:tabular-nums}\n.rec-delta.pos{color:var(--green)}.rec-delta.neg{color:var(--red)}.rec-delta.pick{color:var(--purple);font-size:11px;background:var(--purple-soft);padding:3px 7px;border-radius:6px}\n.rec-del{width:29px;height:29px;border-radius:8px;background:#FBF7FF;color:#A79AC6;font-size:14px;flex:none}\n/* 排行 */\n.rank{background:#fff;border-radius:13px;padding:11px 12px;display:flex;align-items:center;gap:10px;margin-bottom:7px}\n.rank-no{width:24px;height:24px;border-radius:8px;background:var(--purple-soft);color:var(--purple);font-size:12px;font-weight:900;display:flex;align-items:center;justify-content:center;flex:none}\n.rank-no.top1{background:#FFF3D1;color:#B7791F}.rank-no.top2{background:#EEF1F6;color:#64748B}.rank-no.top3{background:#FDEDE3;color:#C05621}\n.rank-name{flex:1;font-size:14px;font-weight:700}\n.rank-score{font-size:17px;font-weight:900}\n/* 我的 */\n.me-card{background:#fff;border-radius:16px;padding:16px;margin-bottom:12px}\n.me-card .name{font-size:19px;font-weight:900;display:flex;align-items:center;gap:8px}\n.me-card .role{font-size:10px;background:var(--purple-soft);color:var(--purple);border-radius:6px;padding:3px 7px;font-weight:700}\n.me-card p{font-size:11px;color:var(--muted);margin-top:8px;line-height:1.7}\n.me-btn{width:100%;height:46px;border-radius:12px;background:#fff;color:var(--red);font-size:14px;font-weight:700;margin-top:4px}\n.me-about-m{background:#fff;border-radius:16px;padding:14px 16px;margin:12px 0}\n.me-about-m .sec{font-size:13px;font-weight:900;display:block;margin-bottom:6px}\n.me-about-m .arow{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px solid var(--line);font-size:12px;line-height:1.55}\n.me-about-m .arow b{color:var(--muted);font-weight:700;flex:none}\n.me-about-m .arow span{text-align:right;color:var(--text);min-width:0;word-break:break-word}\n.me-about-btn{width:100%;height:42px;border-radius:12px;background:#fff;color:var(--purple);font-size:13px;font-weight:800;margin-bottom:10px}\n/* 积分商店 */\n.shop-tip{font-size:11px;color:var(--muted);background:#fff;border:1px solid var(--line);border-radius:12px;padding:9px 11px;line-height:1.65;margin:4px 2px 10px}\n.shop-cards{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}\n.shop-card{background:#fff;border-radius:14px;padding:11px 12px;display:flex;align-items:center;gap:8px;box-shadow:0 2px 10px rgba(76,29,149,.05)}\n.shop-card i{width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-style:normal;font-size:17px;flex:none}\n.shop-card .av-i{background:#E9F7FF;color:#0369A1}\n.shop-card .nm-i{background:#FFF1DC;color:#B45309}\n.shop-card b{display:block;font-size:13px}\n.shop-card span{display:block;font-size:9px;color:var(--muted);margin-top:2px}\n.shop-card em{margin-left:auto;font-style:normal;font-weight:900;color:var(--purple);font-size:12px;white-space:nowrap}\n.shop-stu{background:#fff;border-radius:14px;padding:11px 12px;display:flex;align-items:center;gap:9px;margin-bottom:8px;flex-wrap:wrap;box-shadow:0 2px 10px rgba(76,29,149,.05)}\n.shop-stu .avatar{width:38px;height:38px;font-size:15px;border-radius:11px}\n.shop-stu-info{flex:1;min-width:0}\n.shop-stu-info b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.shop-stu-info span{font-size:10px;color:var(--muted)}\n.shop-stu-score{font-size:16px;font-weight:900;min-width:42px;text-align:right}\n.shop-actions{display:flex;gap:6px;width:100%;margin-top:2px}\n.shop-actions button{flex:1;height:34px;border-radius:9px;font-size:11px;font-weight:800}\n.shop-actions .buy-avatar{background:#E9F7FF;color:#0369A1;border:1px solid #C9E9FA}\n.shop-actions .buy-name{background:#FFF4E3;color:#B45309;border:1px solid #F6DFB8}\n.shop-actions button:disabled{opacity:.4;background:#F4F1F7;color:var(--muted);border-color:var(--line)}\n.shop-preview{display:flex;justify-content:center;margin:4px 0 12px}\n.shop-preview .avatar{width:74px;height:74px;border-radius:18px;font-size:28px;border:2px solid #F1ECFB}\n.swatches{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}\n.swatch{width:30px;height:30px;border-radius:8px;border:2px solid #fff;outline:1px solid var(--line);padding:0}\n.swatch.on{outline:2px solid var(--purple);outline-offset:1px}\n.shop-upload{display:flex;align-items:center;justify-content:center;height:38px;border-radius:10px;background:var(--purple-soft);color:var(--purple-deep);font-size:12px;font-weight:700;margin-bottom:10px;cursor:pointer}\n.shop-balance{font-size:11px;color:var(--muted);background:var(--purple-soft);border-radius:9px;padding:8px 10px;line-height:1.6;margin-bottom:10px}\n.shop-dialog .dialog{max-width:340px}\n.shop-dialog{z-index:100}\n/* 密码弹窗 */\n.dialog-mask{position:fixed;inset:0;background:rgba(28,17,48,.5);z-index:90;display:none;align-items:center;justify-content:center;padding:24px}\n.dialog-mask.show{display:flex}\n.dialog{background:#fff;border-radius:18px;padding:20px 18px;width:100%;max-width:340px}\n.dialog h3{font-size:16px;margin-bottom:6px}\n.dialog p{font-size:12px;color:var(--muted);line-height:1.6;margin-bottom:12px}\n.dialog input{width:100%;height:44px;border:1px solid var(--line);background:#FBF9FE;border-radius:11px;padding:0 12px;font-size:16px;outline:none;margin-bottom:12px}\n.dialog-actions{display:flex;gap:8px}\n.dialog-actions button{flex:1;height:42px;border-radius:11px;font-size:14px;font-weight:700}\n.dlg-cancel{background:var(--purple-soft);color:var(--purple-deep)}\n.dlg-ok{background:var(--purple);color:#fff}\n/* toast */\n.toast{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%) scale(.96);background:rgba(43,33,64,.94);color:#fff;font-size:13px;padding:11px 16px;border-radius:12px;z-index:120;opacity:0;pointer-events:none;transition:.18s;max-width:80vw;text-align:center;line-height:1.5}\n.toast.show{opacity:1;transform:translate(-50%,-50%) scale(1)}\n\n/* ---------- 宠物 ---------- */\n.pet-inlines{display:inline-flex;flex-wrap:wrap;align-items:center;gap:1px;margin-left:3px;max-width:100%;vertical-align:middle}\n.pet-inline{display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;margin-left:0;width:22px;height:22px;flex:none}\n.pet-inline svg{display:block;border-radius:50%}\n.pet-zoo-btn-m:disabled{opacity:.45}\n.pet-zoo-limit-m{font-size:10px;line-height:1.55;color:#92400e;background:#fff8e8;border:1px solid #f5dfb0;border-radius:9px;padding:7px 9px;margin-top:7px}\n.pet-card-m{background:#fff;border-radius:14px;padding:11px 12px;margin-bottom:8px;box-shadow:0 2px 10px rgba(76,29,149,.05)}\n.pet-head-m{display:flex;align-items:center;gap:8px;margin-bottom:6px}\n.pet-head-m b{font-size:14px}\n.pet-head-m .adopt-m{margin-left:auto;height:30px;padding:0 10px;border-radius:9px;background:var(--purple-soft);color:var(--purple-deep);font-size:11px;font-weight:800;flex:none}\n.pet-head-m .adopt-m:disabled{opacity:.55}\n.pet-row-m{display:flex;align-items:center;gap:9px;padding:8px 0;border-top:1px solid var(--line)}\n.pet-av-m{position:relative;width:48px;height:48px;flex:none}\n.pet-av-m svg{display:block;border-radius:50%;background:#f3edff}\n.pet-av-m.dead svg{filter:grayscale(1);opacity:.45}\n.pet-bub-m{position:absolute;left:50%;bottom:calc(100% - 2px);transform:translateX(-50%);background:#2b2140;color:#fff;font-size:10px;line-height:1.3;padding:3px 7px;border-radius:8px;white-space:nowrap;z-index:5}\n.pet-info-m{flex:1;min-width:0}\n.pet-info-m b{font-size:13px;display:flex;align-items:center;gap:5px;flex-wrap:wrap;row-gap:2px}\n.pet-tag-m{font-size:9px;font-weight:800;padding:1px 6px;border-radius:99px;background:#eaf8f0;color:#15803d}\n.pet-tag-m.sad{background:#fff1dc;color:#b45309}.pet-tag-m.sick{background:#fdecec;color:#dc2626}.pet-tag-m.hungry{background:#fff7db;color:#a16207}.pet-tag-m.dead{background:#eee;color:#777}.pet-tag-m.age{background:#f3e8ff;color:#6d28d9}\n.pet-bars-m{display:flex;gap:5px;margin-top:4px}\n.pet-bars-m span{flex:1;height:5px;border-radius:99px;background:#eee6f7;overflow:hidden;display:block}\n.pet-bars-m span em{display:block;height:100%;border-radius:99px}\n.pet-bars-m .hp em{background:#f06a6a}.pet-bars-m .hunger em{background:#f5a524}.pet-bars-m .love em{background:#a855f7}\n.pet-left-m{font-size:9px;color:var(--muted);margin-top:3px}\n.pet-age-line{font-size:10px;color:var(--muted);line-height:1.5;margin:5px 0 2px}\n.pet-age-line b{color:var(--purple-deep)}\n.pet-grid-m{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;max-height:46dvh;overflow-y:auto;margin-bottom:12px}\n.pet-pick-m{background:#fbf9fe;border:1px solid var(--line);border-radius:11px;padding:6px 2px 4px;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:10px;font-weight:700;color:var(--text)}\n.pet-pick-m svg{display:block}\n\n/* 2.8.0 手机端多选批量加扣分 */\n.stu-head-right{display:flex;align-items:center;gap:8px}\n.multi-toggle{height:26px;padding:0 10px;border-radius:13px;background:#fff;color:var(--purple);font-size:11px;font-weight:700;border:1px solid var(--purple-soft)}\n.multi-bar-m{display:none;flex-direction:column;gap:8px;margin:0 14px 10px;padding:10px 12px;border-radius:14px;background:var(--card);box-shadow:0 2px 10px rgba(76,29,149,.06)}\n.multi-bar-m.show{display:flex}\n.mb-row{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted)}\n.mb-row b{color:var(--purple)}\n.mb-row input{flex:1;min-width:0;height:34px;border-radius:10px;border:1px solid #e2d9f3;text-align:center;font-size:14px;color:var(--text);background:#faf8ff}\n.mb-row button{height:32px;padding:0 12px;border-radius:10px;font-size:12px;font-weight:700;color:var(--purple);background:var(--purple-soft);flex:none}\n.mb-row .mb-add{background:var(--green-soft);color:var(--green)}\n.mb-row .mb-sub{background:var(--red-soft);color:var(--red)}\n.stu.sel{box-shadow:inset 0 0 0 2px var(--purple),0 2px 10px rgba(76,29,149,.08);background:#faf7ff}\n.stu .mcheck{width:20px;height:20px;border-radius:7px;border:1.5px solid #b9a6dd;display:flex;align-items:center;justify-content:center;font-size:12px;color:#fff;flex:none;background:#fff;transition:background .12s,border-color .12s,box-shadow .12s}\n.stu.sel .mcheck{background:var(--purple);border-color:var(--purple);box-shadow:0 0 0 2px rgba(124,58,237,.2)}\n.stu .mcheck .mi{stroke:#fff}\n.rec.undone{opacity:.55}\n.rec.undone .rec-main span{text-decoration:line-through}\n\n/* ============ 2.9.0 宠物属性 / 详情 ============ */\n.switch-m{width:38px;height:22px;border-radius:99px;background:#DDD5EC;position:relative;flex:none;transition:.15s}\n.switch-m::after{content:\"\";position:absolute;width:16px;height:16px;border-radius:50%;background:#fff;top:3px;left:3px;transition:.15s;box-shadow:0 1px 3px rgba(0,0,0,.2)}\n.switch-m.on{background:var(--purple)}\n.switch-m.on::after{left:19px}\n.pet-row-m{cursor:pointer}\n.pet-pick-m.on{border-color:var(--purple);box-shadow:inset 0 0 0 2px var(--purple);background:var(--purple-soft)}\n.pet-pick-info-m{background:#FBF9FE;border:1px solid var(--line);border-radius:12px;padding:9px 10px;margin-bottom:11px}\n.pet-pick-info-m .pih{display:flex;align-items:center;gap:8px;margin-bottom:4px}\n.pet-pick-info-m .pih b{font-size:14px}\n.pet-ease-m{font-size:9px;font-weight:800;border-radius:99px;padding:2px 7px;background:#eaf8f0;color:#15803d}\n.pet-ease-m.normal{background:#eef2ff;color:#4338ca}.pet-ease-m.hard{background:#fff1dc;color:#b45309}\n.pet-attrs-m{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;margin-top:5px}\n.pet-attrs-m div{background:#fff;border:1px solid var(--line);border-radius:9px;padding:4px 2px;text-align:center;font-size:9px;color:var(--muted)}\n.pet-attrs-m b{display:block;font-size:12px;color:var(--text)}\n.pet-detail-m{text-align:left}\n.pet-detail-head-m{display:flex;align-items:center;gap:10px;margin-bottom:8px}\n.pet-detail-head-m .pav{width:64px;height:64px;flex:none}\n.pet-detail-head-m .pav svg{display:block;border-radius:50%;background:#f3edff}.pet-detail-head-m .pav.dead svg{filter:grayscale(1);opacity:.45}\n.pet-detail-head-m .pname{font-size:16px;font-weight:900}\n.pet-detail-head-m .psub{font-size:10px;color:var(--muted);margin-top:3px;line-height:1.5}\n.pet-detail-bars-m{display:flex;flex-direction:column;gap:4px;margin:7px 0}\n.pet-detail-bars-m .row{display:flex;align-items:center;gap:6px;font-size:10px;color:var(--muted)}\n.pet-detail-bars-m .row span{width:28px;flex:none}\n.pet-detail-bars-m .bar{flex:1;height:6px;border-radius:99px;background:#eee6f7;overflow:hidden}\n.pet-detail-bars-m .bar em{display:block;height:100%;border-radius:99px}\n.pet-detail-bars-m .hp em{background:#f06a6a}.pet-detail-bars-m .hunger em{background:#f5a524}.pet-detail-bars-m .love em{background:#a855f7}\n.pet-detail-actions-m{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}\n.pet-detail-actions-m button{flex:1;min-width:88px;height:36px;border-radius:10px;font-size:11px;font-weight:800;background:var(--purple-soft);color:var(--purple-deep)}\n.pet-detail-actions-m button.primary{background:var(--purple);color:#fff}\n#petDialog{z-index:101}\n.dialog{max-height:90dvh;overflow-y:auto}\n.pet-detail-actions-m button.danger{background:#FDECEC;color:var(--red)}\n.holiday-form-m{display:grid;grid-template-columns:1fr 1fr;gap:7px}\n.holiday-form-m input{height:38px!important;font-size:13px!important;border-radius:10px!important;padding:0 10px!important}\n.holiday-form-m .h-name-m{grid-column:1/-1}\n.holiday-list-m{margin-top:8px;display:flex;flex-direction:column;gap:6px}\n.holiday-item-m{display:flex;align-items:center;gap:6px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:7px 9px;font-size:11px;color:var(--muted)}\n.holiday-item-m b{color:var(--text);font-size:12px}\n.holiday-item-m span{flex:1;min-width:0}\n.holiday-item-m button{border:none;background:none;color:#dc2626;font-size:14px;font-weight:800;padding:2px 4px}\n.petshop-filter-m{display:flex;align-items:center;gap:7px;margin:0 2px 9px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:5px 8px;box-shadow:0 2px 10px rgba(76,29,149,.04)}\n.petshop-filter-m .mi{width:17px;height:17px;color:var(--purple);flex:none}\n.petshop-filter-m select{flex:1;height:32px;border:none;background:transparent;font-size:13px;font-weight:700;color:var(--text);outline:none;min-width:0}\n.petshop-card-m{background:#fff;border-radius:14px;padding:11px 12px;margin-bottom:8px;box-shadow:0 2px 10px rgba(76,29,149,.05)}\n.petshop-head-m{display:flex;align-items:center;gap:8px;margin-bottom:3px}\n.petshop-head-m .pav-m{width:38px;height:38px;flex:none}\n.petshop-head-m .pav-m svg{display:block;border-radius:50%;background:#f3edff}\n.petshop-head-m b{font-size:14px}\n.petshop-head-m span{font-size:10px;color:var(--muted)}\n.petshop-gear-m{font-size:10px;color:var(--muted);margin:3px 0 7px}\n.petshop-items-m{display:grid;grid-template-columns:1fr 1fr;gap:6px}\n.petshop-item-m{display:flex;align-items:center;gap:4px;border:1px solid #d9c8fb;background:var(--purple-soft);color:var(--purple-deep);border-radius:9px;padding:7px 8px;font-size:11px;font-weight:800;text-align:left}\n.petshop-item-m em{margin-left:auto;font-style:normal;font-size:10px}\n.petshop-item-m:disabled{opacity:.45}\n.petpk-grid-m{display:flex;flex-direction:column;gap:8px}\n.petpk-side-m{background:#fff;border:1px solid var(--line);border-radius:13px;padding:10px}\n.petpk-side-m select{width:100%;height:38px;border:1px solid var(--line);border-radius:10px;background:#FBF9FE;font-size:13px;padding:0 8px;margin-bottom:8px;color:var(--text)}\n.petpk-pet-m{display:flex;align-items:center;gap:8px}\n.petpk-pet-m svg{display:block;border-radius:50%;background:#f3edff;flex:none}\n.petpk-pet-m b{font-size:13px;display:block}\n.petpk-pet-m span{font-size:10px;color:var(--muted)}\n.petpk-vs-m{text-align:center;font-weight:900;color:var(--purple);font-size:13px}\n.petpk-prob-m{text-align:center;font-size:12px;font-weight:800;color:var(--purple-deep);margin:8px 0 4px}\n.petpk-result-m{background:var(--purple-soft);border:1px solid #d9c8fb;border-radius:11px;padding:9px 10px;font-size:12px;font-weight:800;color:var(--purple-deep);text-align:center;margin:6px 0 8px;line-height:1.5}\n@media (max-width:360px){.petshop-items-m{grid-template-columns:1fr}}\n\n/* 2.12.0 多班级 */\n.brand b{cursor:pointer}\n.brand b::after{content:' ▾';font-size:10px;opacity:.55;font-weight:700}\n.class-list-m{display:flex;flex-direction:column;gap:8px;margin-bottom:12px}\n.class-row-m{background:#fff;border:1px solid var(--line);border-radius:13px;padding:10px 11px;display:flex;align-items:center;gap:8px}\n.class-row-m.active{border-color:var(--purple);box-shadow:0 0 0 2px rgba(124,58,237,.08)}\n.class-info-m{flex:1;min-width:0}\n.class-info-m b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.class-info-m span{font-size:10px;color:var(--muted)}\n.class-btns-m{display:flex;align-items:center;gap:5px;flex:none}\n.class-btns-m button{height:28px;padding:0 8px;border-radius:8px;font-size:10px;font-weight:800;background:var(--purple-soft);color:var(--purple-deep)}\n.class-btns-m button.danger{background:var(--red-soft);color:var(--red)}\n.class-btns-m button:disabled{opacity:.4}\n.class-cur-m{font-size:10px;font-weight:800;color:var(--purple);background:var(--purple-soft);padding:4px 8px;border-radius:8px}\n.class-create-m{display:flex;gap:7px}\n.class-create-m input{flex:1;min-width:0;height:40px;border:1px solid #e2d9f3;border-radius:11px;padding:0 12px;font-size:13px;background:#faf8ff;color:var(--text)}\n.class-create-m button{height:40px;padding:0 14px;border-radius:11px;background:var(--purple);color:#fff;font-size:12px;font-weight:800;flex:none}\n\n/* 2.14.0 动物园 / 自绘 SVG 图标 */\n.mi{width:1em;height:1em;display:inline-block;vertical-align:-.12em;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}\n.fab-item i .mi{width:23px;height:23px}\n.rec-del .mi{width:15px;height:15px}\n.shop-card .mi{width:19px;height:19px}\n.sheet-head button .mi{width:16px;height:16px}\n.holiday-item-m button .mi{width:15px;height:15px}\n.mcheck .mi{width:13px;height:13px;stroke-width:2.2}\n.pet-zoo-btn-m{height:25px;padding:0 8px;border-radius:8px;background:var(--purple-soft);color:var(--purple-deep);font-size:10px;font-weight:800;flex:none}\n.pet-row-m.in-zoo{background:#fbf7ff}\n.pet-zoo-btn-m.pet-zoo-slow-m{opacity:1;background:#fff8e8;color:#92400e;border:1px solid #f5dfb0}\n.zoo-tag-m{font-size:9px;font-weight:800;color:#0f766e;background:#e6faf6;border-radius:99px;padding:2px 7px;flex:none;margin-left:4px}\n.zoo-slow-tag-m{margin-left:auto;font-size:9px;font-weight:800;color:#b45309;background:#fff3d6;border:1px solid #f5dfb0;border-radius:99px;padding:1px 6px;flex:none;white-space:nowrap}\n.zoo-summary-m{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:9px}\n.zoo-limit-m{font-size:11px;color:#92400e;background:#fff8e8;border:1px solid #f5dfb0;border-radius:10px;padding:7px 10px;margin-bottom:8px;line-height:1.55}\n.zoo-stat-m{background:#fff;border-radius:11px;padding:8px 4px;text-align:center;font-size:9px;color:var(--muted);box-shadow:0 2px 10px rgba(76,29,149,.04)}\n.zoo-stat-m b{display:flex;align-items:center;justify-content:center;gap:3px;font-size:13px;color:var(--purple-deep);margin-bottom:2px}\n.zoo-stat-m b .mi{width:13px;height:13px}\n.zoo-card-m{background:#fff;border:1px solid var(--line);border-radius:14px;padding:10px 11px;margin-bottom:8px;box-shadow:0 2px 10px rgba(76,29,149,.05)}\n.zoo-card-head-m{display:flex;align-items:center;gap:8px;margin-bottom:7px}\n.zoo-av-m{width:44px;height:44px;flex:none;border-radius:50%;background:#f3edff;display:flex;align-items:center;justify-content:center}\n.zoo-av-m svg{display:block}\n.zoo-who-m{flex:1;min-width:0}\n.zoo-who-m b{display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.zoo-who-m span{display:block;font-size:10px;color:var(--muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.zoo-coin-m{display:flex;align-items:center;gap:5px;background:#fff8e8;border:1px solid #f5dfb0;color:#92400e;border-radius:10px;padding:7px 9px;font-size:12px;font-weight:800}\n.zoo-coin-m .mi{width:15px;height:15px;color:#d97706}\n.zoo-coin-m b{font-size:16px}\n.shop-emoji{width:18px;height:18px;vertical-align:-3px;margin-right:2px;display:inline-block;flex:none}\n.zoo-meta-m{display:flex;align-items:center;gap:4px;font-size:10px;color:var(--muted);margin-top:5px;flex-wrap:wrap}\n.zoo-meta-m .mi{width:12px;height:12px}\n.zoo-actions-m{display:flex;gap:6px;margin-top:8px}\n.zoo-actions-m button{flex:1;height:34px;border-radius:10px;font-size:11px;font-weight:800;background:var(--purple-soft);color:var(--purple-deep);display:flex;align-items:center;justify-content:center;gap:4px}\n.zoo-actions-m button.primary{background:var(--purple);color:#fff}\n.zoo-actions-m button .mi{width:13px;height:13px}\n.zoo-empty-m{text-align:center;color:var(--muted);font-size:12px;padding:24px 12px;background:#fff;border:1px dashed var(--line);border-radius:14px;line-height:1.8}\n.zoo-detail-m{background:#fff8e8;border:1px solid #f5dfb0;border-radius:11px;padding:8px 10px;margin-top:8px;font-size:11px;color:#92400e;line-height:1.7}\n.zoo-detail-m .zt{display:flex;align-items:center;gap:5px;flex-wrap:wrap}\n.zoo-detail-m .zt b{font-size:15px}\n.zoo-detail-m .mi{width:14px;height:14px}\n.zoo-detail-m button{margin-top:6px;width:100%;height:36px;border-radius:10px;background:var(--purple);color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:5px}\n\n/* 2.18.0 纯净模式 */\nbody.pure-mode .pure-hide{display:none!important}\n.me-pure-m{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid var(--line);border-radius:14px;padding:11px 12px;margin:0 0 10px;box-shadow:0 2px 10px rgba(76,29,149,.04)}\n.me-pure-m .txt{flex:1;min-width:0}\n.me-pure-m b{display:block;font-size:13px;color:var(--text)}\n.me-pure-m span{display:block;font-size:10px;color:var(--muted);line-height:1.5;margin-top:2px}\n.me-pure-btn{flex:none;height:30px;padding:0 12px;border-radius:99px;border:1px solid #d9c8fb;background:var(--purple-soft);color:var(--purple-deep);font-size:11px;font-weight:800}\n.me-pure-btn.on{background:var(--purple);border-color:var(--purple);color:#fff}\n</style>\n</head>\n<body>\n<svg xmlns=\"http://www.w3.org/2000/svg\" style=\"display:none\" aria-hidden=\"true\">\n  <symbol id=\"mi-clock\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3.2 2\"/></symbol>\n  <symbol id=\"mi-trophy\" viewBox=\"0 0 24 24\"><path d=\"M7 4h10v5a5 5 0 0 1-10 0V4Z\"/><path d=\"M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3\"/><path d=\"M12 14v4M8 21h8M9.5 18h5\"/></symbol>\n  <symbol id=\"mi-gift\" viewBox=\"0 0 24 24\"><rect x=\"3.5\" y=\"8\" width=\"17\" height=\"4\" rx=\"1\"/><path d=\"M5 12v8h14v-8M12 8v12\"/><path d=\"M12 8c-1.5-4-6-4-6-1.5S9.5 8 12 8Zm0 0c1.5-4 6-4 6-1.5S14.5 8 12 8Z\"/></symbol>\n  <symbol id=\"mi-paw\" viewBox=\"0 0 24 24\"><ellipse cx=\"7.2\" cy=\"8.2\" rx=\"2\" ry=\"2.7\"/><ellipse cx=\"12\" cy=\"6.2\" rx=\"2\" ry=\"2.7\"/><ellipse cx=\"16.8\" cy=\"8.2\" rx=\"2\" ry=\"2.7\"/><ellipse cx=\"19.5\" cy=\"12.4\" rx=\"1.7\" ry=\"2.2\"/><path d=\"M7.6 15.4c0-2.2 2-4.1 4.4-4.1s4.4 1.9 4.4 4.1c0 1.5-1.1 2.4-2.4 2.2-.9-.2-1.2-.7-2-.7s-1.1.5-2 .7c-1.3.2-2.4-.7-2.4-2.2Z\"/></symbol>\n  <symbol id=\"mi-zoo\" viewBox=\"0 0 24 24\"><path d=\"M4 21V10a8 8 0 0 1 16 0v11\"/><path d=\"M2.5 21h19\"/><path d=\"M7.2 21v-6.8M16.8 21v-6.8\"/><circle cx=\"9.2\" cy=\"10.4\" r=\"1.1\"/><circle cx=\"14.8\" cy=\"10.4\" r=\"1.1\"/><path d=\"M8.9 15.2c.7-1.3 2.2-1.3 3.1-1.3s2.4 0 3.1 1.3c.5 1.1-.3 2.2-1.4 2-.8-.1-1.1-.5-1.7-.5s-.9.4-1.7.5c-1.1.2-1.9-.9-1.4-2Z\"/></symbol>\n  <symbol id=\"mi-shop\" viewBox=\"0 0 24 24\"><path d=\"M4.2 9.5 5.6 5h12.8l1.4 4.5\"/><path d=\"M5 9.5V20h14V9.5\"/><path d=\"M9 20v-5.5h6V20\"/><path d=\"M3.8 9.5a2 2 0 0 0 4.1 0 2 2 0 0 0 4.1 0 2 2 0 0 0 4.1 0 2 2 0 0 0 4.1 0\"/><path d=\"M8 5v4.5M12 5v4.5M16 5v4.5\"/></symbol>\n  <symbol id=\"mi-swords\" viewBox=\"0 0 24 24\"><path d=\"M4 3.5 15 14.5\"/><path d=\"M4 3.5h3.5L18 14\"/><path d=\"m14.5 17 3.8-3.8\"/><path d=\"m16.8 15.2 4 4\"/><path d=\"m17.6 19.8 2.2-2.2\"/><path d=\"m20 3.5-11 11\"/><path d=\"M20 3.5h-3.5L6 14\"/><path d=\"m9.5 17-3.8-3.8\"/><path d=\"m7.2 15.2-4 4\"/><path d=\"m6.4 19.8-2.2-2.2\"/></symbol>\n  <symbol id=\"mi-class\" viewBox=\"0 0 24 24\"><path d=\"M3 21h18\"/><path d=\"M5 21V9.5l7-4.5 7 4.5V21\"/><path d=\"M9.5 21v-5.5h5V21\"/><path d=\"M12 5V2.8h4.2l-1.2 1.8 1.2 1.6H12\"/><path d=\"M8.5 12h7\"/><path d=\"M8.5 15h7\"/></symbol>\n  <symbol id=\"mi-gear\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.08A1.7 1.7 0 0 0 8.98 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.62 15 1.7 1.7 0 0 0 3.08 14H3v-4h.08A1.7 1.7 0 0 0 4.6 8.98a1.7 1.7 0 0 0-.34-1.87l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 8.96 4.62 1.7 1.7 0 0 0 10 3.08V3h4v.08a1.7 1.7 0 0 0 1.02 1.54 1.7 1.7 0 0 0 1.87-.34l.06-.06 2.83 2.83-.06.06a1.7 1.7 0 0 0-.34 1.87A1.7 1.7 0 0 0 20.92 10H21v4h-.08A1.7 1.7 0 0 0 19.4 15Z\"/></symbol>\n  <symbol id=\"mi-user\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21c0-4.2 3.6-7 8-7s8 2.8 8 7\"/></symbol>\n  <symbol id=\"mi-lock\" viewBox=\"0 0 24 24\"><rect x=\"5\" y=\"10.5\" width=\"14\" height=\"10\" rx=\"2\"/><path d=\"M8 10.5V8a4 4 0 0 1 8 0v2.5\"/><circle cx=\"12\" cy=\"15.5\" r=\"1.2\"/></symbol>\n  <symbol id=\"mi-trash\" viewBox=\"0 0 24 24\"><path d=\"M4 7h16M9 7V4.5h6V7M6.5 7l.9 13h9.2l.9-13\"/><path d=\"M10 11v5.5M14 11v5.5\"/></symbol>\n  <symbol id=\"mi-image\" viewBox=\"0 0 24 24\"><rect x=\"3.5\" y=\"4.5\" width=\"17\" height=\"15\" rx=\"2.5\"/><circle cx=\"8.5\" cy=\"9.5\" r=\"1.4\"/><path d=\"m4 17 5-4.5 4 3.5 3-2.5 4 3.5\"/></symbol>\n  <symbol id=\"mi-pencil\" viewBox=\"0 0 24 24\"><path d=\"m4 20 4.2-1 10.6-10.6a2 2 0 0 0 0-2.8l-.4-.4a2 2 0 0 0-2.8 0L5 15.8 4 20Z\"/><path d=\"m14.2 6.8 3 3M5 15.8l3.2 3.2\"/></symbol>\n  <symbol id=\"mi-x\" viewBox=\"0 0 24 24\"><path d=\"m5 5 14 14M19 5 5 19\"/></symbol>\n  <symbol id=\"mi-check\" viewBox=\"0 0 24 24\"><path d=\"m4.5 12.5 5 5 10-11\"/></symbol>\n  <symbol id=\"mi-coin\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"8.5\"/><circle cx=\"12\" cy=\"12\" r=\"4.7\"/><path d=\"M12 8.6v6.8M9.8 10.4h4.4M9.8 13.6h4.4\"/></symbol>\n  <symbol id=\"mi-visitor\" viewBox=\"0 0 24 24\"><circle cx=\"8.8\" cy=\"8.2\" r=\"2.6\"/><path d=\"M3.2 20c0-3 2.3-5.2 5.6-5.2s5.6 2.2 5.6 5.2\"/><circle cx=\"17.2\" cy=\"9.2\" r=\"2\"/><path d=\"M15.8 15.4c2.8-.2 5 1.6 5 4.6\"/></symbol>\n  <symbol id=\"sm-medicine\" viewBox=\"210 -1915 2392 2392\"><path fill=\"#000000\" d=\"M1907 431Q1775 431 1658 383Q1542 335 1448 241L446 -761Q353 -854 304 -972Q256 -1089 256 -1220Q256 -1355 307 -1473Q358 -1591 446 -1679Q534 -1767 652 -1818Q770 -1869 905 -1869Q1034 -1869 1154 -1820Q1273 -1770 1364 -1679L2366 -677Q2459 -584 2508 -466Q2556 -349 2556 -218Q2556 -83 2505 35Q2454 153 2366 241Q2278 329 2160 380Q2042 431 1907 431Z\"/><path fill=\"#E81224\" d=\"M1761 -1078Q1758 -1073 1758 -1068Q1757 -1064 1757 -1059Q1757 -1030 1758 -1000Q1760 -970 1760 -941Q1760 -928 1745 -902Q1730 -876 1706 -843Q1683 -810 1654 -774Q1625 -739 1598 -706Q1570 -674 1548 -649Q1525 -624 1513 -613Q1503 -603 1482 -582Q1460 -562 1432 -536Q1405 -510 1375 -482Q1345 -455 1318 -432Q1292 -408 1272 -392Q1251 -375 1243 -373Q1231 -369 1213 -368Q1195 -367 1175 -367Q1155 -367 1136 -368Q1118 -368 1104 -368Q1090 -368 1075 -368Q1060 -367 1046 -364L547 -863Q475 -935 437 -1026Q399 -1118 399 -1220Q399 -1290 417 -1354Q435 -1419 468 -1475Q501 -1531 548 -1577Q594 -1623 650 -1656Q706 -1689 770 -1707Q835 -1725 905 -1725Q1007 -1725 1098 -1687Q1190 -1649 1262 -1577Z\"/><path fill=\"#FFC83D\" d=\"M1761 -1078 2264 -575Q2336 -503 2374 -412Q2412 -320 2412 -218Q2412 -148 2394 -84Q2376 -19 2343 37Q2310 93 2264 140Q2218 186 2162 219Q2106 252 2042 270Q1977 288 1907 288Q1805 288 1713 250Q1621 211 1549 139L1046 -364Q1047 -512 1104 -642Q1160 -771 1257 -868Q1354 -964 1484 -1020Q1613 -1077 1761 -1078Z\"/></symbol><symbol id=\"sm-armor\" viewBox=\"-62.4 -1914.4 2361.8 2361.8\"><path fill=\"#000000\" d=\"M256 -1222V-1499Q435 -1677 649 -1773Q863 -1869 1118 -1869Q1372 -1869 1587 -1773Q1802 -1677 1981 -1499V-1222Q1981 -967 1919 -740Q1857 -512 1744 -310Q1630 -108 1471 70Q1312 247 1118 402Q924 246 766 68Q607 -109 494 -310Q380 -512 318 -740Q256 -967 256 -1222Z\"/><path fill=\"#CCCCCC\" d=\"M1118 -1725Q1218 -1725 1316 -1706Q1414 -1688 1506 -1652Q1597 -1615 1681 -1562Q1765 -1508 1837 -1438V-1222Q1837 -1007 1786 -806Q1735 -606 1641 -424Q1547 -242 1414 -81Q1281 80 1118 215Q955 80 822 -81Q690 -242 596 -424Q502 -606 451 -806Q400 -1007 400 -1222V-1438Q472 -1507 556 -1560Q640 -1614 732 -1650Q823 -1687 920 -1706Q1018 -1725 1118 -1725Z\"/><path fill=\"#E81224\" d=\"M1331 -1328 1311 -710Q1310 -697 1310 -684Q1310 -671 1310 -658Q1310 -633 1310 -609Q1311 -585 1311 -560Q1311 -520 1309 -480Q1307 -440 1301 -401Q1296 -371 1286 -344Q1276 -316 1268 -287L1203 -59L1118 24Q986 -99 880 -240Q774 -382 699 -540Q624 -697 584 -868Q543 -1040 543 -1222V-1374Q664 -1477 812 -1529Q960 -1581 1118 -1581L1247 -1532Z\"/><path fill=\"#F2F2F2\" d=\"M1693 -1374V-1222Q1693 -1057 1659 -898Q1625 -740 1562 -593Q1499 -446 1408 -312Q1317 -177 1203 -59L1047 -216L1190 -360L1047 -503L1190 -647L1047 -791L1190 -935L1047 -1078L1190 -1222L1047 -1366L1190 -1510L1118 -1581Q1276 -1581 1424 -1529Q1572 -1477 1693 -1374Z\"/></symbol><symbol id=\"sm-toy\" viewBox=\"137.5 -1915 2392 2392\"><path fill=\"#000000\" d=\"M2261 -347Q2335 -289 2373 -206Q2411 -124 2411 -30Q2411 63 2374 147Q2337 231 2274 294Q2211 357 2128 394Q2044 431 1951 431Q1907 431 1865 422L1522 351Q1521 351 1514 352Q1508 352 1500 353Q1491 354 1484 354Q1476 355 1474 355Q1439 357 1404 358Q1369 359 1334 359Q1271 359 1210 356Q1194 355 1178 353Q1161 351 1145 351Q1143 351 1128 354Q1112 358 1092 362Q1073 366 1056 370Q1038 373 1034 374Q1001 381 960 390Q919 400 876 409Q833 418 792 424Q750 431 717 431Q624 431 540 394Q456 357 393 294Q330 231 293 147Q256 63 256 -30Q256 -124 295 -206Q334 -289 407 -347Q400 -378 400 -415Q400 -480 424 -536Q448 -591 489 -632Q530 -673 586 -696Q642 -719 707 -719Q750 -798 810 -863H667L691 -935H631L771 -1353Q730 -1396 708 -1450Q687 -1505 687 -1564Q687 -1627 711 -1682Q735 -1738 776 -1780Q818 -1821 874 -1845Q930 -1869 993 -1869Q1052 -1869 1107 -1847Q1162 -1825 1205 -1783Q1237 -1791 1269 -1794Q1301 -1797 1333 -1797Q1397 -1797 1462 -1783Q1505 -1825 1560 -1847Q1615 -1869 1675 -1869Q1738 -1869 1794 -1845Q1849 -1821 1891 -1780Q1933 -1738 1957 -1682Q1981 -1627 1981 -1564Q1981 -1505 1959 -1450Q1937 -1396 1897 -1353L2036 -935H1976L2000 -863H1858Q1918 -798 1961 -719Q2025 -719 2082 -696Q2138 -673 2179 -632Q2220 -591 2244 -536Q2268 -480 2268 -415Q2268 -378 2261 -347Z\"/><path fill=\"#D48C00\" d=\"M2071 -281Q2116 -271 2152 -248Q2189 -224 2214 -190Q2240 -157 2254 -116Q2268 -75 2268 -29Q2268 35 2242 92Q2216 150 2172 194Q2129 237 2071 262Q2013 288 1950 288Q1921 288 1894 282Q1841 271 1790 260Q1738 249 1686 238Q1652 231 1615 225Q1578 219 1547 203Q1493 211 1440 214Q1387 216 1333 216Q1279 216 1226 214Q1174 211 1120 203Q1109 208 1098 212Q1086 217 1074 219L774 282Q747 288 718 288Q655 288 597 262Q539 236 496 192Q452 149 426 92Q400 34 400 -29Q400 -75 414 -116Q428 -157 454 -190Q479 -224 516 -248Q552 -271 597 -281Q572 -308 558 -342Q543 -377 543 -414Q543 -448 556 -478Q568 -507 590 -528Q611 -550 640 -562Q670 -575 704 -575Q739 -575 772 -588Q805 -602 825 -634Q834 -649 842 -665Q850 -681 860 -696Q900 -756 954 -802Q1008 -848 1073 -879Q1038 -905 1010 -937Q982 -969 960 -1006H867L891 -1078H831L935 -1392Q915 -1412 896 -1430Q878 -1447 864 -1466Q849 -1486 840 -1510Q831 -1533 831 -1563Q831 -1596 844 -1626Q856 -1655 878 -1677Q899 -1699 928 -1712Q958 -1725 992 -1725Q1022 -1725 1046 -1716Q1069 -1707 1089 -1692Q1109 -1677 1127 -1658Q1145 -1639 1165 -1619Q1205 -1636 1248 -1644Q1290 -1653 1334 -1653Q1378 -1653 1420 -1644Q1462 -1636 1502 -1619Q1522 -1639 1540 -1658Q1558 -1677 1578 -1692Q1598 -1707 1622 -1716Q1645 -1725 1675 -1725Q1708 -1725 1738 -1712Q1767 -1699 1789 -1677Q1811 -1655 1824 -1626Q1837 -1596 1837 -1563Q1837 -1533 1828 -1510Q1819 -1487 1804 -1467Q1790 -1447 1771 -1429Q1752 -1411 1732 -1392L1837 -1078H1777L1801 -1006H1707Q1664 -931 1595 -879Q1726 -816 1807 -696Q1818 -681 1826 -666Q1834 -650 1843 -634Q1860 -606 1891 -590Q1922 -575 1954 -575Q1990 -575 2021 -564Q2052 -553 2075 -532Q2098 -511 2111 -481Q2124 -451 2124 -414Q2124 -377 2110 -342Q2096 -308 2071 -281Z\"/><path fill=\"#FFD679\" d=\"M1666 -223Q1625 -220 1588 -202Q1550 -185 1520 -157Q1490 -129 1469 -93Q1448 -57 1441 -17Q1387 0 1333 0Q1280 0 1226 -17Q1219 -58 1198 -94Q1178 -130 1148 -158Q1118 -185 1080 -202Q1042 -220 1001 -223Q987 -255 980 -290Q974 -324 974 -359Q974 -434 1002 -500Q1031 -565 1080 -614Q1129 -662 1194 -690Q1260 -719 1334 -719Q1408 -719 1474 -690Q1539 -662 1588 -614Q1636 -565 1664 -500Q1693 -434 1693 -360Q1693 -287 1666 -223ZM527 -29Q527 -57 536 -81Q546 -105 564 -122Q581 -140 604 -150Q628 -160 657 -160Q694 -160 728 -144Q762 -129 788 -102Q814 -76 830 -42Q846 -8 846 29Q846 86 810 122Q774 159 717 159Q680 159 646 144Q611 128 585 102Q559 76 543 42Q527 8 527 -29ZM2141 -29Q2141 8 2125 42Q2109 76 2083 102Q2057 128 2022 144Q1988 159 1951 159Q1894 159 1858 124Q1821 88 1821 31Q1821 -6 1836 -41Q1852 -76 1878 -102Q1905 -128 1939 -144Q1973 -160 2011 -160Q2069 -160 2105 -124Q2141 -87 2141 -29ZM615 -414Q615 -453 640 -478Q666 -503 704 -503Q729 -503 752 -492Q775 -482 792 -464Q810 -447 820 -424Q831 -401 831 -376Q831 -338 806 -313Q780 -288 742 -288Q717 -288 694 -298Q671 -309 654 -326Q636 -344 626 -366Q615 -389 615 -414ZM2053 -414Q2053 -389 2042 -366Q2032 -344 2014 -326Q1997 -309 1974 -298Q1951 -288 1926 -288Q1888 -288 1862 -313Q1837 -338 1837 -377Q1837 -402 1848 -424Q1858 -447 1876 -464Q1893 -482 1916 -492Q1938 -503 1963 -503Q2001 -503 2027 -478Q2053 -452 2053 -414ZM1099 -1584Q1022 -1534 972 -1457Q960 -1468 948 -1480Q936 -1491 926 -1504Q915 -1516 908 -1530Q902 -1545 902 -1563Q902 -1582 909 -1598Q916 -1615 928 -1627Q941 -1639 958 -1646Q974 -1653 993 -1653Q1011 -1653 1026 -1646Q1040 -1640 1052 -1630Q1065 -1620 1076 -1608Q1087 -1596 1099 -1584ZM1696 -1457Q1671 -1495 1639 -1527Q1607 -1559 1569 -1584Q1581 -1596 1592 -1608Q1603 -1621 1616 -1630Q1628 -1640 1642 -1646Q1657 -1653 1675 -1653Q1713 -1653 1739 -1627Q1765 -1601 1765 -1563Q1765 -1545 1758 -1530Q1752 -1516 1742 -1504Q1733 -1491 1720 -1480Q1708 -1469 1696 -1457ZM1262 -1150H1406Q1436 -1150 1462 -1138Q1488 -1127 1508 -1108Q1527 -1088 1538 -1062Q1549 -1036 1549 -1006Q1549 -978 1543 -957Q1537 -936 1526 -918Q1515 -901 1500 -885Q1485 -869 1467 -852L1456 -842Q1403 -791 1334 -791Q1306 -791 1284 -798Q1263 -804 1245 -816Q1227 -827 1210 -842Q1194 -858 1176 -876L1169 -884Q1118 -935 1118 -1006Q1118 -1036 1129 -1062Q1140 -1088 1160 -1108Q1179 -1127 1206 -1138Q1232 -1150 1262 -1150Z\"/><path fill=\"#000000\" d=\"M1046 -1222V-1294Q1046 -1324 1067 -1345Q1088 -1366 1118 -1366Q1148 -1366 1169 -1345Q1190 -1324 1190 -1294V-1222Q1190 -1192 1169 -1171Q1148 -1150 1118 -1150Q1088 -1150 1067 -1171Q1046 -1192 1046 -1222ZM1477 -1222V-1294Q1477 -1323 1498 -1344Q1520 -1366 1549 -1366Q1579 -1366 1600 -1345Q1621 -1324 1621 -1294V-1222Q1621 -1192 1600 -1171Q1579 -1150 1549 -1150Q1520 -1150 1498 -1172Q1477 -1193 1477 -1222ZM1333 -970Q1322 -970 1313 -976Q1304 -982 1296 -991Q1289 -1000 1282 -1010Q1276 -1019 1270 -1026Q1262 -1036 1262 -1047Q1262 -1060 1272 -1069Q1281 -1078 1294 -1078H1373Q1387 -1078 1396 -1069Q1406 -1060 1406 -1046Q1406 -1036 1398 -1026Q1392 -1019 1386 -1010Q1379 -1000 1371 -991Q1363 -982 1354 -976Q1344 -970 1333 -970Z\"/><path fill=\"#E6808A\" d=\"M1429 -899Q1389 -862 1334 -862Q1279 -862 1239 -899Q1266 -902 1291 -914Q1316 -927 1334 -948Q1352 -927 1377 -914Q1402 -902 1429 -899Z\"/></symbol><symbol id=\"sm-trough\" viewBox=\"210 -1915 2392 2392\"><path fill=\"#000000\" d=\"M2556 -1546Q2556 -1478 2528 -1414Q2500 -1351 2449 -1306Q2405 -1267 2360 -1230Q2316 -1192 2271 -1154Q2329 -1118 2380 -1072Q2432 -1026 2471 -972Q2510 -917 2533 -854Q2556 -791 2556 -719Q2556 -560 2515 -414Q2474 -267 2399 -139Q2324 -11 2219 94Q2114 199 1986 274Q1858 349 1711 390Q1564 431 1406 431Q1247 431 1100 390Q954 349 826 274Q698 199 593 94Q488 -11 413 -139Q338 -267 297 -414Q256 -561 256 -719Q256 -804 286 -877Q317 -950 369 -1010Q421 -1071 490 -1120Q558 -1168 633 -1206Q708 -1243 786 -1270Q863 -1296 934 -1313Q1050 -1341 1168 -1354Q1287 -1366 1406 -1366Q1466 -1366 1525 -1362Q1584 -1359 1644 -1353L1988 -1756Q2033 -1810 2098 -1840Q2163 -1869 2233 -1869H2304Q2356 -1869 2402 -1849Q2448 -1829 2482 -1795Q2516 -1761 2536 -1715Q2556 -1669 2556 -1617Z\"/><path fill=\"#F03A17\" d=\"M2412 -719Q2412 -580 2376 -452Q2340 -323 2274 -211Q2209 -99 2118 -8Q2026 84 1914 150Q1802 215 1674 251Q1545 287 1406 287Q1267 287 1138 251Q1010 215 898 150Q786 84 694 -8Q603 -99 538 -211Q472 -323 436 -452Q400 -580 400 -719Z\"/><path fill=\"#EF6950\" d=\"M400 -719Q400 -787 430 -845Q461 -903 512 -951Q562 -999 626 -1036Q691 -1074 759 -1103Q827 -1132 894 -1152Q960 -1171 1014 -1183Q1111 -1203 1209 -1212Q1307 -1222 1406 -1222Q1505 -1222 1603 -1212Q1701 -1203 1798 -1183Q1852 -1171 1918 -1152Q1985 -1132 2053 -1103Q2121 -1074 2186 -1036Q2250 -999 2300 -951Q2351 -903 2382 -845Q2412 -787 2412 -719Q2412 -650 2382 -592Q2351 -535 2300 -487Q2250 -439 2186 -402Q2121 -364 2053 -335Q1985 -306 1918 -286Q1852 -266 1798 -255Q1701 -235 1603 -226Q1505 -216 1406 -216Q1307 -216 1209 -226Q1111 -235 1014 -255Q960 -266 894 -286Q827 -306 759 -335Q691 -364 626 -402Q562 -439 512 -487Q461 -535 430 -592Q400 -650 400 -719Z\"/><path fill=\"#F03A17\" d=\"M2340 -719Q2340 -680 2327 -647H485Q472 -680 472 -719Q472 -780 503 -832Q534 -883 584 -924Q634 -966 698 -999Q761 -1032 827 -1056Q893 -1080 955 -1096Q1017 -1111 1064 -1120Q1149 -1136 1234 -1143Q1320 -1150 1406 -1150Q1492 -1150 1577 -1143Q1662 -1136 1747 -1120Q1794 -1111 1856 -1096Q1918 -1080 1984 -1056Q2050 -1032 2114 -999Q2178 -966 2228 -924Q2278 -883 2309 -832Q2340 -781 2340 -719Z\"/><path fill=\"#FFD679\" d=\"M1406 -288Q1323 -288 1241 -295Q1159 -302 1077 -316Q1030 -324 973 -338Q916 -351 856 -371Q797 -391 739 -418Q681 -444 631 -478Q581 -513 543 -554Q505 -596 486 -647Q505 -697 543 -739Q581 -781 631 -816Q681 -850 739 -876Q797 -903 856 -923Q916 -943 973 -956Q1030 -970 1077 -978Q1159 -992 1241 -999Q1323 -1006 1406 -1006Q1489 -1006 1571 -999Q1653 -992 1735 -978Q1782 -970 1839 -956Q1896 -943 1956 -923Q2015 -903 2073 -876Q2131 -850 2181 -816Q2231 -781 2269 -739Q2307 -697 2326 -647Q2307 -596 2269 -554Q2231 -513 2181 -478Q2131 -444 2073 -418Q2015 -391 1956 -371Q1896 -351 1839 -338Q1782 -324 1735 -316Q1653 -302 1571 -295Q1489 -288 1406 -288Z\"/><path fill=\"#EBA300\" d=\"M723 -755Q738 -755 748 -744Q759 -734 759 -719Q759 -704 748 -694Q738 -683 723 -683Q708 -683 698 -694Q687 -704 687 -719Q687 -734 698 -744Q708 -755 723 -755ZM723 -611Q738 -611 748 -600Q759 -590 759 -575Q759 -560 748 -550Q738 -539 723 -539Q708 -539 698 -550Q687 -560 687 -575Q687 -590 698 -600Q708 -611 723 -611ZM867 -611Q882 -611 892 -600Q903 -590 903 -575Q903 -560 892 -550Q882 -539 867 -539Q852 -539 842 -550Q831 -560 831 -575Q831 -590 842 -600Q852 -611 867 -611Z\"/><path fill=\"#CCCCCC\" d=\"M2304 -1725Q2326 -1725 2346 -1716Q2366 -1708 2380 -1694Q2395 -1679 2404 -1659Q2412 -1639 2412 -1617V-1592Q2412 -1567 2411 -1543Q2410 -1519 2404 -1496Q2399 -1474 2387 -1453Q2375 -1432 2353 -1413L1540 -719H1292L2097 -1663Q2123 -1692 2158 -1708Q2194 -1725 2233 -1725Z\"/><path fill=\"#F2F2F2\" d=\"M1693 -1006Q1771 -1103 1848 -1198Q1925 -1292 2003 -1388Q2012 -1400 2032 -1425Q2052 -1450 2074 -1478Q2096 -1505 2116 -1528Q2136 -1552 2146 -1560Q2158 -1570 2169 -1576Q2180 -1581 2196 -1581Q2226 -1581 2247 -1560Q2268 -1539 2268 -1509Q2268 -1493 2262 -1482Q2257 -1471 2247 -1459Q2239 -1449 2216 -1429Q2192 -1409 2164 -1387Q2137 -1365 2112 -1345Q2087 -1325 2075 -1316Q1979 -1238 1884 -1161Q1790 -1084 1693 -1006Z\"/></symbol>\n</svg>\n\n<!-- 登录 -->\n<section class=\"auth\" id=\"auth\">\n  <div class=\"auth-logo\">分</div>\n  <h1>班级积分大师</h1>\n  <p class=\"sub\">手机端 · 与电脑端实时同步</p>\n  <div class=\"auth-card\">\n    <div class=\"tabs\">\n      <button id=\"tabLogin\" class=\"on\" onclick=\"switchAuth('login')\">登录</button>\n      <button id=\"tabRegister\" onclick=\"switchAuth('register')\">注册</button>\n    </div>\n    <div class=\"field\">\n      <label>老师姓名</label>\n      <input id=\"authName\" maxlength=\"20\" placeholder=\"请输入姓名\" autocomplete=\"username\">\n    </div>\n    <div class=\"field\">\n      <label>密码</label>\n      <input id=\"authPass\" type=\"password\" maxlength=\"60\" placeholder=\"至少 6 位\" autocomplete=\"current-password\">\n    </div>\n    <button class=\"btn-main\" id=\"authBtn\" onclick=\"submitAuth()\">登录</button>\n  </div>\n</section>\n\n<!-- 主界面 -->\n<section class=\"app hide\" id=\"app\">\n  <header class=\"top\">\n    <div class=\"top-row\">\n      <div class=\"brand\">\n        <div class=\"brand-badge\">分</div>\n        <div><b id=\"className\" onclick=\"openSheet('classes')\">班级积分大师</b><small><i class=\"dot\" id=\"syncDot\"></i><span id=\"syncText\">已连接</span></small></div>\n      </div>\n      <button class=\"user-chip\" onclick=\"openSheet('me')\"><span id=\"userName\">老师</span><span>›</span></button>\n    </div>\n    <div class=\"stats\">\n      <div class=\"stat\"><b id=\"statCount\">0</b><span>学生</span></div>\n      <div class=\"stat\"><b id=\"statTotal\">0</b><span>总积分</span></div>\n      <div class=\"stat\"><b id=\"statAvg\">0</b><span>平均分</span></div>\n    </div>\n  </header>\n\n  <div class=\"stu-head\"><h2>学生积分</h2><div class=\"stu-head-right\"><small id=\"stuHint\">点 + / − 直接加减分</small><button class=\"multi-toggle\" id=\"multiToggleM\" onclick=\"toggleMultiM()\">多选</button></div></div>\n  <div class=\"multi-bar-m\" id=\"multiBarM\">\n    <div class=\"mb-row\"><span>已选 <b id=\"multiCountM\">0</b> 人</span><button onclick=\"multiSelectAllM()\">全选</button><button onclick=\"toggleMultiM(false)\">取消</button></div>\n    <div class=\"mb-row\"><input id=\"multiScoreM\" type=\"number\" inputmode=\"decimal\" min=\"0.5\" max=\"999\" step=\"0.5\" value=\"1\"><button class=\"mb-add\" onclick=\"batchScoreM(1)\">加分</button><button class=\"mb-sub\" onclick=\"batchScoreM(-1)\">扣分</button></div>\n  </div>\n  <div class=\"students\" id=\"studentList\"></div>\n  <div class=\"empty hide\" id=\"emptyTip\">还没有学生<br>先在电脑端添加学生并登录同步</div>\n\n  <div class=\"fab-wrap\">\n    <div class=\"fab-items\" id=\"fabItems\">\n      <div class=\"fab-item\" onclick=\"openSheet('records')\"><span>最近记录</span><i><svg class=\"mi\"><use href=\"#mi-clock\"></use></svg></i></div>\n      <div class=\"fab-item\" onclick=\"openSheet('rank')\"><span>排行榜</span><i><svg class=\"mi\"><use href=\"#mi-trophy\"></use></svg></i></div>\n      <div class=\"fab-item\" onclick=\"openSheet('shop')\"><span>积分商店</span><i><svg class=\"mi\"><use href=\"#mi-gift\"></use></svg></i></div>\n      <div class=\"fab-item\" onclick=\"openSheet('pets')\"><span>宠物</span><i><svg class=\"mi\"><use href=\"#mi-paw\"></use></svg></i></div>\n      <div class=\"fab-item pure-hide\" onclick=\"openSheet('zoo')\"><span>动物园</span><i><svg class=\"mi\"><use href=\"#mi-zoo\"></use></svg></i></div>\n      <div class=\"fab-item pure-hide\" onclick=\"openSheet('petshop')\"><span>宠物商店</span><i><svg class=\"mi\"><use href=\"#mi-shop\"></use></svg></i></div>\n      <div class=\"fab-item pure-hide\" onclick=\"openSheet('petpk')\"><span>宠物PK</span><i><svg class=\"mi\"><use href=\"#mi-swords\"></use></svg></i></div>\n      <div class=\"fab-item\" onclick=\"openSheet('classes')\"><span>班级管理</span><i><svg class=\"mi\"><use href=\"#mi-class\"></use></svg></i></div>\n      <div class=\"fab-item\" onclick=\"openSheet('admin')\"><span>后台</span><i><svg class=\"mi\"><use href=\"#mi-gear\"></use></svg></i></div>\n      <div class=\"fab-item\" onclick=\"openSheet('me')\"><span>我的</span><i><svg class=\"mi\"><use href=\"#mi-user\"></use></svg></i></div>\n    </div>\n    <button class=\"fab\" id=\"fab\" onclick=\"toggleFab()\">+</button>\n  </div>\n</section>\n\n<!-- 遮罩 + 面板 -->\n<div class=\"mask\" id=\"mask\" onclick=\"closeSheet()\"></div>\n<div class=\"sheet\" id=\"sheet\">\n  <div class=\"sheet-grip\"></div>\n  <div class=\"sheet-head\"><h3 id=\"sheetTitle\">最近记录</h3><button onclick=\"closeSheet()\" title=\"关闭\"><svg class=\"mi\"><use href=\"#mi-x\"></use></svg></button></div>\n  <div class=\"sheet-body\" id=\"sheetBody\"></div>\n</div>\n\n<!-- 登录密码 -->\n<div class=\"dialog-mask\" id=\"pwdDialog\">\n  <div class=\"dialog\">\n    <h3>需要登录密码</h3>\n    <input id=\"pwdInput\" type=\"password\" maxlength=\"60\" placeholder=\"输入你的登录密码\">\n    <div class=\"dialog-actions\">\n      <button class=\"dlg-cancel\" onclick=\"closePwd()\">取消</button>\n      <button class=\"dlg-ok\" id=\"pwdOk\" onclick=\"confirmPwd()\">确认删除</button>\n    </div>\n  </div>\n</div>\n\n<div class=\"dialog-mask shop-dialog\" id=\"shopDialog\">\n  <div class=\"dialog\">\n    <h3 id=\"shopDlgTitle\">积分商店</h3>\n    <p id=\"shopDlgDesc\"></p>\n    <div id=\"shopDlgBody\"></div>\n    <div class=\"dialog-actions\">\n      <button class=\"dlg-cancel\" onclick=\"closeShopDialog()\">取消</button>\n      <button class=\"dlg-ok\" id=\"shopDlgOk\" onclick=\"confirmShop()\">确认兑换</button>\n    </div>\n  </div>\n</div>\n\n<div class=\"dialog-mask shop-dialog\" id=\"petDetailDialog\">\n  <div class=\"dialog\">\n    <div id=\"petDetailBodyM\" class=\"pet-detail-m\"></div>\n    <div id=\"petDetailActionsM\" class=\"pet-detail-actions-m\"></div>\n  </div>\n</div>\n\n<div class=\"dialog-mask shop-dialog\" id=\"petDialog\">\n  <div class=\"dialog\">\n    <h3 id=\"petDlgTitle\">领养宠物</h3>\n    <p id=\"petDlgDesc\"></p>\n    <div class=\"pet-grid-m\" id=\"petGridBody\"></div>\n    <div class=\"pet-pick-info-m\" id=\"petPickInfoM\"></div>\n    <div class=\"dialog-actions\">\n      <button class=\"dlg-cancel\" onclick=\"closePetDialog()\">取消</button>\n      <button class=\"dlg-ok\" id=\"petDlgOk\" onclick=\"mobileConfirmPetPick()\">确认领养</button>\n    </div>\n  </div>\n</div>\n\n<div class=\"toast\" id=\"toast\"></div>\n\n<script>\nconst API = location.origin;\nlet token = localStorage.getItem('csm_token') || '';\nlet me = null;\nlet data = null;\nlet authMode = 'login';\nlet pollTimer = null;\nlet pendingDeleteRid = null;\nlet filterInitial = 'ALL';\nlet busy = false;\nlet shopState = null;\nlet petAdoptSid = null;\nlet petDialogMode = 'adopt';\nlet petReplacePid = null;\nlet petPickKindM = 'cat';\nlet petDetailM = null;\nlet petBubblesM = {};\nlet classes = [];\nlet activeClassId = localStorage.getItem('csm_class') || '';\nlet classBusy = false;\nlet clockSkew = 0;\nfunction nowMs(){ return Date.now() + clockSkew; }\n\n/* ===== 宠物图鉴：Win10 Emoji 字体（Segoe UI Emoji 1.29）动物头像，逐层导出为彩色 SVG 原图，30 种 ===== */\nconst PET_KINDS = [\n  { id:'cat', name:'橘猫', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2484 -832Q2519 -774 2538 -708Q2556 -643 2556 -575V-121Q2556 -116 2544 -78Q2532 -40 2514 16Q2496 71 2474 136Q2452 202 2432 262Q2412 322 2396 368Q2381 414 2376 431H1478V287Q1478 244 1490 204Q1503 163 1526 128Q1549 94 1582 66Q1614 39 1654 22Q1659 7 1666 -10Q1673 -27 1679 -44Q1685 -61 1689 -78Q1693 -95 1693 -111V-144H1290L1078 431H615V287Q615 209 654 143Q692 77 759 38V-332L662 -575H508Q456 -575 410 -595Q364 -615 330 -649Q296 -683 276 -729Q256 -775 256 -827V-994L472 -1210V-1330Q472 -1367 486 -1400Q500 -1433 524 -1458Q549 -1482 582 -1496Q614 -1510 651 -1510Q693 -1510 724 -1495Q754 -1480 783 -1452L1044 -1204Q1009 -1256 992 -1316Q975 -1375 975 -1438Q975 -1527 1009 -1606Q1043 -1684 1102 -1742Q1160 -1801 1238 -1835Q1317 -1869 1406 -1869Q1451 -1869 1490 -1852Q1529 -1835 1558 -1806Q1588 -1776 1605 -1737Q1622 -1698 1622 -1653Q1622 -1610 1606 -1572Q1590 -1533 1562 -1504Q1534 -1474 1496 -1456Q1458 -1439 1415 -1438H1981Q2085 -1438 2176 -1398Q2268 -1359 2336 -1290Q2405 -1222 2444 -1130Q2484 -1039 2484 -935Z\"/><path fill=\"#FFB900\" d=\"M2340 -789Q2375 -742 2394 -688Q2412 -633 2412 -575V-144Q2412 -142 2406 -122Q2399 -102 2390 -78Q2382 -54 2374 -31Q2366 -8 2364 0L2357 4H2203L2197 0V-144Q2125 -213 2054 -283Q1983 -353 1912 -425Q1909 -426 1906 -426Q1904 -427 1901 -427H1194V-295Q1181 -273 1172 -248Q1164 -222 1155 -199Q1136 -149 1118 -100Q1100 -51 1083 0Q1068 5 1048 6Q1028 6 1012 6Q986 6 962 5Q937 4 911 4L903 0V-360L759 -719H543L400 -935L615 -1150V-1330Q615 -1345 626 -1356Q636 -1366 651 -1366Q660 -1366 666 -1362Q673 -1358 679 -1352L1118 -935H1194L1196 -931H1323L1328 -935H1479L1483 -931H1612L1616 -935H1767L1771 -931H1898L1905 -935Q1931 -935 1956 -936Q1981 -936 2007 -936Q2056 -936 2104 -930Q2152 -924 2197 -904V-935Q2197 -980 2180 -1019Q2163 -1058 2134 -1087Q2104 -1116 2065 -1133Q2026 -1150 1981 -1150H1550V-1154L1546 -1159V-1287L1550 -1291H1981Q1981 -1294 1983 -1294Q2056 -1294 2121 -1266Q2186 -1237 2235 -1188Q2284 -1139 2312 -1074Q2340 -1008 2340 -935Z\"/><path fill=\"#FFFFFF\" d=\"M1406 -1150Q1346 -1150 1294 -1172Q1241 -1195 1202 -1234Q1163 -1273 1140 -1326Q1118 -1378 1118 -1438Q1118 -1496 1141 -1548Q1164 -1601 1204 -1640Q1243 -1679 1295 -1702Q1347 -1725 1406 -1725Q1436 -1725 1457 -1704Q1478 -1683 1478 -1653Q1478 -1624 1456 -1602Q1435 -1581 1406 -1581Q1376 -1581 1350 -1570Q1324 -1559 1304 -1540Q1285 -1520 1274 -1494Q1262 -1468 1262 -1438Q1262 -1408 1274 -1382Q1285 -1356 1304 -1336Q1324 -1317 1350 -1306Q1376 -1294 1406 -1294H1554V-1150ZM1909 -431 2053 -288H1190V-431ZM1765 143 1813 0 1823 -4H1993L2001 0L1837 287H1622Q1622 257 1633 231Q1644 205 1664 186Q1683 166 1709 154Q1735 143 1765 143ZM903 143V0H1083L975 287H759Q759 257 770 231Q782 205 802 186Q821 166 847 154Q873 143 903 143ZM2197 0H2364L2268 287H2053Q2053 257 2064 231Q2076 205 2096 186Q2115 166 2141 154Q2167 143 2197 143ZM543 -935Q565 -935 584 -926Q604 -918 619 -903Q634 -888 642 -868Q651 -849 651 -827Q651 -804 642 -784Q634 -765 620 -750Q605 -736 585 -728Q565 -719 543 -719H508Q485 -719 466 -728Q446 -736 432 -750Q417 -765 408 -784Q400 -804 400 -827V-935Z\"/><path fill=\"#D48C00\" d=\"M1837 -288H2053L2125 -216L2001 0H1813Q1830 -33 1835 -74Q1840 -115 1840 -158Q1840 -193 1838 -226Q1837 -259 1837 -288ZM1478 -647V-935H1622V-647Q1622 -618 1600 -596Q1579 -575 1550 -575Q1520 -575 1499 -596Q1478 -617 1478 -647ZM1765 -935H1909V-719Q1909 -689 1888 -668Q1867 -647 1837 -647Q1807 -647 1786 -668Q1765 -689 1765 -719ZM1190 -719V-935H1334V-719Q1334 -689 1313 -668Q1292 -647 1262 -647Q1232 -647 1211 -668Q1190 -689 1190 -719Z\"/><path fill=\"#F7894A\" d=\"M400 -827V-935H508Z\"/><path fill=\"#000000\" d=\"M651 -1078Q666 -1078 676 -1068Q687 -1057 687 -1042V-971Q687 -956 676 -946Q666 -935 651 -935Q636 -935 626 -946Q615 -956 615 -971V-1042Q615 -1057 626 -1068Q636 -1078 651 -1078Z\"/></path>' },\n  { id:'dog', name:'小狗', vb:'209 -1807.5 2393 2393', svg:\n    '<path fill=\"#000000\" d=\"M1550 431V287Q1550 244 1562 203Q1575 162 1598 128Q1621 93 1654 66Q1686 39 1726 22L1794 -182Q1752 -164 1709 -154Q1666 -144 1621 -144H1407V178L1279 431H831V287Q831 209 870 143Q908 77 975 38V-38L888 -212Q842 -241 805 -281Q768 -321 742 -368Q715 -415 701 -468Q687 -521 687 -575V-702Q658 -676 620 -662Q583 -647 543 -647Q498 -647 459 -664Q420 -681 391 -710Q362 -740 345 -779Q328 -818 328 -863V-935Q328 -946 329 -956Q330 -967 333 -978Q308 -1013 293 -1048Q278 -1082 270 -1118Q261 -1154 258 -1192Q255 -1229 255 -1271Q255 -1295 256 -1318Q256 -1342 256 -1366H556Q583 -1394 614 -1420Q645 -1447 680 -1466Q714 -1486 752 -1498Q790 -1510 831 -1510H1123L1411 -1078H1637Q1621 -1129 1621 -1186Q1621 -1282 1658 -1367Q1695 -1452 1758 -1516Q1822 -1579 1907 -1616Q1992 -1653 2088 -1653Q2185 -1653 2270 -1616Q2355 -1580 2418 -1516Q2482 -1453 2519 -1368Q2556 -1283 2556 -1186Q2556 -1132 2544 -1080Q2532 -1029 2508 -982Q2485 -934 2452 -892Q2419 -851 2377 -818Q2412 -736 2412 -647V-331L2555 -116V178L2428 431Z\"/><path fill=\"#E81224\" d=\"M615 -863Q615 -833 594 -812Q573 -791 543 -791Q514 -791 493 -812Q472 -834 472 -863V-935Q472 -966 492 -986Q512 -1006 543 -1006H615Z\"/><path fill=\"#FFD679\" d=\"M2412 144 2340 287H2124Q2124 257 2136 231Q2147 205 2166 186Q2186 166 2212 155Q2238 144 2268 144V0L2112 -118L2034 -128Q2026 -139 2018 -154Q2009 -168 2000 -182Q1991 -196 1981 -209Q1971 -222 1962 -231Q1951 -241 1938 -249Q1926 -257 1914 -267Q1881 -294 1862 -333Q1843 -372 1839 -414Q1805 -356 1747 -322Q1689 -288 1622 -288H1263V144L1190 287H975Q975 257 986 231Q997 205 1016 186Q1036 166 1062 155Q1088 144 1118 144V-72L997 -316Q959 -334 928 -361Q898 -388 876 -422Q854 -455 842 -494Q831 -533 831 -575V-935H687Q601 -935 531 -980Q461 -1026 425 -1104L469 -1190L543 -1222H615L631 -1239Q651 -1260 674 -1282Q697 -1304 722 -1323Q747 -1342 774 -1354Q802 -1366 831 -1366H1046L1334 -935H2091Q2117 -960 2148 -988Q2179 -1016 2206 -1047Q2232 -1078 2250 -1112Q2268 -1147 2268 -1186Q2268 -1223 2254 -1256Q2240 -1288 2216 -1312Q2191 -1337 2158 -1351Q2125 -1365 2088 -1365Q2052 -1365 2020 -1352Q1987 -1339 1961 -1313Q1909 -1260 1909 -1184V-1006Q1875 -1010 1848 -1026Q1821 -1043 1802 -1068Q1784 -1092 1774 -1122Q1765 -1153 1765 -1186Q1765 -1253 1790 -1312Q1816 -1371 1860 -1415Q1904 -1459 1963 -1484Q2022 -1510 2089 -1510Q2156 -1510 2214 -1484Q2273 -1459 2317 -1415Q2361 -1371 2386 -1312Q2412 -1253 2412 -1186Q2412 -1129 2394 -1078Q2375 -1026 2342 -984Q2308 -943 2262 -914Q2215 -884 2160 -871Q2195 -843 2216 -812Q2238 -782 2250 -748Q2261 -715 2265 -678Q2269 -640 2269 -597Q2269 -519 2268 -442Q2268 -366 2268 -288L2411 -72Z\"/><path fill=\"#EBA300\" d=\"M2112 -118 1909 287H1693Q1693 257 1704 231Q1716 205 1736 186Q1755 166 1781 155Q1807 144 1837 144L1962 -231ZM1119 -1076Q1119 -1053 1110 -1034Q1102 -1014 1088 -1000Q1073 -985 1053 -977Q1033 -969 1011 -969Q989 -969 970 -977Q950 -985 935 -1000Q920 -1014 912 -1033Q903 -1052 903 -1075Q903 -1105 919 -1134L1011 -1294L1103 -1134Q1111 -1120 1115 -1106Q1119 -1093 1119 -1076Z\"/><path fill=\"#000000\" d=\"M795 -1294Q810 -1294 820 -1284Q831 -1273 831 -1258V-1186Q831 -1171 820 -1160Q810 -1150 795 -1150Q780 -1150 770 -1160Q759 -1171 759 -1186V-1258Q759 -1273 770 -1284Q780 -1294 795 -1294Z\"/><path fill=\"#757575\" d=\"M543 -1222 425 -1104Q400 -1162 400 -1222Z\"/></path>' },\n  { id:'rabbit', name:'兔子', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2422 -110Q2451 -81 2476 -54Q2500 -27 2518 2Q2536 32 2546 66Q2556 101 2556 144Q2556 203 2534 256Q2511 308 2472 347Q2433 386 2380 408Q2328 431 2269 431Q2220 431 2174 415Q2127 399 2089 368Q2051 398 2004 414Q1958 431 1909 431H759V287Q759 209 798 143Q836 77 903 38V-196Q873 -227 852 -264Q831 -301 814 -341Q798 -381 784 -422Q771 -464 757 -503H723Q627 -503 542 -540Q457 -577 394 -641Q330 -705 293 -790Q256 -875 256 -971V-1088L565 -1273Q625 -1309 692 -1331Q760 -1353 830 -1361L1264 -1795Q1291 -1822 1318 -1837Q1345 -1852 1374 -1859Q1402 -1866 1433 -1868Q1464 -1869 1499 -1869H1514Q1555 -1869 1588 -1854Q1622 -1838 1646 -1812Q1669 -1786 1682 -1750Q1694 -1715 1694 -1676Q1694 -1633 1690 -1591Q1686 -1549 1668 -1510H1725Q1778 -1510 1815 -1505Q1852 -1500 1882 -1486Q1912 -1473 1940 -1448Q1969 -1424 2006 -1385Q2032 -1357 2046 -1327Q2059 -1297 2059 -1258Q2059 -1226 2050 -1201Q2041 -1176 2026 -1154Q2010 -1133 1990 -1114Q1970 -1095 1949 -1076L1937 -1065Q2056 -1041 2156 -979Q2257 -917 2330 -828Q2402 -738 2443 -628Q2484 -517 2484 -396Q2484 -322 2468 -250Q2453 -177 2422 -110Z\"/><path fill=\"#FFFFFF\" d=\"M2412 144Q2412 174 2400 200Q2389 226 2370 246Q2350 265 2324 276Q2298 287 2268 287Q2237 287 2214 276Q2190 265 2167 245L2053 144Q2053 174 2042 200Q2030 226 2010 246Q1991 265 1965 276Q1939 287 1909 287H1262Q1262 257 1274 231Q1285 205 1304 186Q1324 166 1350 155Q1376 144 1406 144H1753Q1696 141 1646 118Q1595 94 1558 55Q1521 16 1500 -35Q1478 -86 1478 -144V-288H1334L1119 287H903Q903 257 914 231Q926 205 946 186Q965 166 991 155Q1017 144 1047 144V-261Q1018 -282 994 -310Q971 -339 958 -373L857 -647H723Q671 -647 624 -663Q576 -679 536 -708Q496 -736 466 -776Q436 -816 419 -865L459 -944L400 -1006L639 -1150Q696 -1184 762 -1202Q828 -1220 894 -1222L1366 -1694Q1391 -1719 1423 -1723Q1455 -1727 1487 -1727Q1506 -1727 1518 -1724Q1531 -1722 1538 -1716Q1545 -1709 1548 -1698Q1550 -1686 1550 -1668V-1660Q1550 -1628 1546 -1596Q1541 -1564 1518 -1541L1343 -1366H1777Q1813 -1366 1838 -1347Q1862 -1328 1885 -1304L1894 -1294L1824 -1234H1271L1145 -1168L1262 -935H1801Q1912 -935 2010 -892Q2109 -850 2182 -777Q2255 -704 2298 -606Q2340 -507 2340 -396Q2340 -313 2315 -234Q2290 -154 2242 -86L2370 42Q2390 62 2401 88Q2412 115 2412 144Z\"/><path fill=\"#000000\" d=\"M831 -1150Q861 -1150 882 -1129Q903 -1108 903 -1078V-1006Q903 -977 882 -956Q860 -935 831 -935Q802 -935 780 -956Q759 -977 759 -1006V-1078Q759 -1108 780 -1129Q801 -1150 831 -1150Z\"/><path fill=\"#EE9889\" d=\"M1894 -1294Q1902 -1286 1908 -1278Q1914 -1269 1914 -1258Q1914 -1242 1898 -1224Q1883 -1205 1861 -1188Q1839 -1172 1816 -1161Q1793 -1150 1777 -1150H1047Q1047 -1180 1058 -1206Q1069 -1232 1088 -1252Q1108 -1271 1134 -1282Q1160 -1294 1190 -1294ZM400 -1006H544Q544 -980 534 -956Q525 -931 508 -912Q491 -893 468 -880Q445 -868 419 -865Q410 -891 405 -918Q400 -944 400 -971Z\"/></path>' },\n  { id:'hamster', name:'仓鼠', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2556 -1402Q2556 -1334 2537 -1270Q2518 -1207 2482 -1152Q2447 -1097 2398 -1052Q2348 -1008 2287 -979L2427 -623Q2453 -557 2468 -494Q2484 -432 2484 -360Q2484 -264 2456 -172Q2429 -81 2375 -2Q2394 21 2403 50Q2412 78 2412 108Q2412 150 2393 188Q2374 226 2340 251Q2340 289 2326 322Q2312 354 2288 378Q2264 403 2231 417Q2198 431 2161 431Q2099 431 2049 392L1912 283Q1893 285 1874 286Q1856 287 1837 287Q1760 287 1687 269Q1678 304 1658 334Q1638 364 1610 386Q1582 407 1548 419Q1514 431 1478 431H1334Q1297 431 1263 419Q1229 407 1202 386Q1174 364 1154 334Q1134 305 1125 269Q1051 287 975 287Q956 287 938 286Q919 285 900 283L763 392Q713 431 651 431Q613 431 580 417Q548 403 524 378Q500 354 486 322Q472 289 472 251Q437 225 418 188Q400 151 400 108Q400 78 409 50Q418 21 437 -2Q383 -81 356 -172Q328 -264 328 -360Q328 -432 344 -494Q359 -557 385 -623L525 -979Q464 -1008 414 -1052Q365 -1097 330 -1152Q294 -1207 275 -1270Q256 -1334 256 -1402Q256 -1498 293 -1583Q330 -1668 394 -1732Q457 -1795 542 -1832Q627 -1869 723 -1869Q780 -1869 834 -1856Q889 -1842 938 -1816Q987 -1790 1030 -1753Q1072 -1716 1105 -1670Q1177 -1697 1252 -1711Q1328 -1725 1406 -1725Q1563 -1725 1707 -1671Q1774 -1764 1874 -1816Q1974 -1869 2089 -1869Q2185 -1869 2270 -1832Q2355 -1795 2418 -1732Q2482 -1668 2519 -1583Q2556 -1498 2556 -1402Z\"/><path fill=\"#CCCCCC\" d=\"M1262 215V-144H1550V215Q1550 245 1529 266Q1508 287 1478 287H1334Q1304 287 1283 266Q1262 245 1262 215Z\"/><path fill=\"#EE9889\" d=\"M723 -1725Q790 -1725 849 -1700Q908 -1674 952 -1630Q996 -1586 1022 -1528Q1047 -1469 1047 -1402V-1078H723Q656 -1078 598 -1104Q539 -1129 495 -1173Q451 -1217 426 -1276Q400 -1335 400 -1402Q400 -1469 426 -1528Q451 -1586 495 -1630Q539 -1674 598 -1700Q656 -1725 723 -1725ZM2089 -1725Q2156 -1725 2214 -1700Q2273 -1674 2317 -1630Q2361 -1586 2386 -1528Q2412 -1469 2412 -1402Q2412 -1335 2386 -1276Q2361 -1217 2317 -1173Q2273 -1129 2214 -1104Q2156 -1078 2089 -1078H1765V-1402Q1765 -1469 1790 -1528Q1816 -1586 1860 -1630Q1904 -1674 1963 -1700Q2022 -1725 2089 -1725Z\"/><path fill=\"#EF6950\" d=\"M723 -1581Q760 -1581 793 -1567Q826 -1553 850 -1528Q875 -1504 889 -1472Q903 -1439 903 -1402V-1222H723Q685 -1222 652 -1236Q620 -1250 596 -1274Q571 -1299 557 -1332Q543 -1364 543 -1402Q543 -1439 557 -1472Q571 -1504 596 -1528Q620 -1553 653 -1567Q686 -1581 723 -1581ZM2089 -1581Q2126 -1581 2158 -1567Q2191 -1553 2216 -1528Q2240 -1504 2254 -1472Q2268 -1439 2268 -1402Q2268 -1365 2254 -1332Q2240 -1299 2216 -1274Q2191 -1250 2158 -1236Q2126 -1222 2089 -1222H1909V-1402Q1909 -1439 1923 -1472Q1937 -1504 1962 -1528Q1986 -1553 2019 -1567Q2052 -1581 2089 -1581Z\"/><path fill=\"#FFFFFF\" d=\"M1360 -1497 2340 -360Q2340 -256 2300 -164Q2261 -73 2192 -4Q2124 64 2032 104Q1941 144 1837 144Q1771 144 1708 127Q1645 110 1589 78Q1533 46 1486 1Q1440 -44 1406 -101Q1372 -44 1326 1Q1279 46 1223 78Q1167 110 1104 127Q1041 144 975 144Q871 144 779 104Q687 65 619 -4Q551 -72 512 -164Q472 -256 472 -360Q472 -416 484 -466Q497 -516 517 -567L738 -1127Q764 -1194 804 -1254Q843 -1315 894 -1366Z\"/><path fill=\"#FFB900\" d=\"M1406 -1581Q1518 -1581 1620 -1549Q1722 -1517 1808 -1458Q1895 -1398 1962 -1314Q2029 -1231 2073 -1129Q2130 -995 2182 -860Q2235 -726 2286 -589L2294 -567Q2314 -514 2327 -466Q2340 -417 2340 -360H1765Q1691 -360 1626 -388Q1560 -416 1511 -465Q1462 -514 1434 -580Q1406 -645 1406 -719V-1006Q1406 -1080 1378 -1146Q1349 -1211 1300 -1260Q1252 -1309 1186 -1338Q1121 -1366 1047 -1366H894Q997 -1471 1128 -1526Q1259 -1581 1406 -1581Z\"/><path fill=\"#EE9889\" d=\"M1406 -72Q1392 -72 1378 -77Q1365 -82 1355 -93L1190 -288H1622L1457 -93Q1447 -82 1434 -77Q1420 -72 1406 -72Z\"/><path fill=\"#757575\" d=\"M1873 -216Q1886 -216 1896 -208L2255 79Q2268 91 2268 108Q2268 123 2258 133Q2248 143 2233 143Q2227 143 2221 142Q2215 140 2210 136L1851 -152Q1837 -163 1837 -180Q1837 -195 1848 -206Q1858 -216 1873 -216ZM1801 -72Q1814 -72 1824 -64L2183 223Q2197 234 2197 251Q2197 266 2186 276Q2176 287 2161 287Q2148 287 2138 279L1779 -8Q1765 -19 1765 -36Q1765 -51 1776 -62Q1786 -72 1801 -72ZM543 107Q543 90 557 79L916 -208Q926 -216 939 -216Q954 -216 964 -206Q975 -195 975 -180Q975 -163 961 -152L602 136Q597 140 591 142Q585 143 579 143Q564 143 554 132Q543 122 543 107ZM615 251Q615 234 629 223L988 -64Q998 -72 1011 -72Q1026 -72 1036 -62Q1047 -51 1047 -36Q1047 -19 1033 -8L674 279Q664 287 651 287Q636 287 626 276Q615 266 615 251Z\"/><path fill=\"#000000\" d=\"M1011 -863Q1033 -863 1052 -854Q1072 -846 1086 -831Q1101 -816 1110 -796Q1118 -777 1118 -755V-611Q1118 -589 1110 -570Q1101 -550 1086 -535Q1072 -520 1052 -512Q1033 -503 1011 -503Q989 -503 970 -512Q950 -520 935 -535Q920 -550 912 -570Q903 -589 903 -611V-755Q903 -777 912 -796Q920 -816 935 -831Q950 -846 970 -854Q989 -863 1011 -863ZM1801 -863Q1823 -863 1842 -854Q1862 -846 1877 -831Q1892 -816 1900 -796Q1909 -777 1909 -755V-611Q1909 -589 1900 -570Q1892 -550 1877 -535Q1862 -520 1842 -512Q1823 -503 1801 -503Q1779 -503 1760 -512Q1740 -520 1725 -535Q1710 -550 1702 -570Q1693 -589 1693 -611V-755Q1693 -777 1702 -796Q1710 -816 1725 -831Q1740 -846 1760 -854Q1779 -863 1801 -863Z\"/></path>' },\n  { id:'panda', name:'熊猫', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2308 -1307Q2319 -1287 2328 -1266Q2336 -1244 2345 -1222L2511 -811Q2556 -698 2556 -575Q2556 -436 2503 -314Q2450 -193 2347 -99Q2322 -76 2296 -58Q2270 -39 2242 -21L1704 332Q1668 356 1634 374Q1599 392 1563 405Q1527 418 1488 424Q1450 431 1406 431Q1362 431 1324 424Q1285 418 1249 405Q1213 392 1178 374Q1144 356 1108 332L565 -24Q538 -41 512 -60Q486 -79 462 -101Q412 -146 374 -200Q335 -255 309 -316Q283 -377 270 -442Q256 -508 256 -575Q256 -635 266 -694Q277 -753 300 -809L468 -1225Q476 -1246 484 -1266Q493 -1287 504 -1307Q400 -1406 400 -1546Q400 -1613 426 -1672Q451 -1731 494 -1774Q538 -1818 597 -1844Q656 -1869 723 -1869Q792 -1869 852 -1842Q913 -1815 961 -1765Q1065 -1816 1178 -1842Q1290 -1869 1406 -1869Q1522 -1869 1634 -1842Q1747 -1816 1851 -1765Q1899 -1816 1959 -1842Q2019 -1869 2089 -1869Q2156 -1869 2214 -1844Q2273 -1818 2317 -1774Q2361 -1730 2386 -1672Q2412 -1613 2412 -1546Q2412 -1506 2405 -1474Q2398 -1443 2385 -1416Q2372 -1388 2352 -1362Q2333 -1336 2308 -1307Z\"/><path fill=\"#757575\" d=\"M543 -1545Q543 -1582 557 -1615Q571 -1648 596 -1672Q620 -1697 652 -1711Q685 -1725 723 -1725Q758 -1725 792 -1712Q825 -1698 850 -1673L1030 -1493L776 -1239L596 -1418Q543 -1471 543 -1545ZM1782 -1493 1962 -1673Q1987 -1698 2020 -1712Q2054 -1725 2089 -1725Q2126 -1725 2158 -1711Q2191 -1697 2216 -1672Q2240 -1648 2254 -1615Q2268 -1582 2268 -1545Q2268 -1470 2216 -1418L2036 -1239Z\"/><path fill=\"#E5E5E5\" d=\"M1406 -1725Q1542 -1725 1666 -1686Q1790 -1646 1894 -1574Q1998 -1501 2079 -1398Q2160 -1296 2211 -1171L2378 -757Q2395 -714 2404 -668Q2412 -622 2412 -575Q2412 -503 2396 -442Q2379 -380 2348 -327Q2317 -274 2272 -228Q2226 -183 2168 -144Q2032 -52 1896 36Q1759 124 1622 214H1190Q1053 124 916 36Q780 -52 644 -144Q586 -183 540 -228Q495 -274 464 -327Q433 -380 416 -442Q400 -503 400 -575Q400 -622 408 -668Q417 -714 434 -757L601 -1171Q652 -1297 733 -1399Q814 -1501 918 -1574Q1022 -1646 1146 -1686Q1269 -1725 1406 -1725Z\"/><path fill=\"#383838\" d=\"M971 -1222Q1016 -1222 1056 -1205Q1096 -1188 1126 -1158Q1155 -1128 1172 -1088Q1190 -1049 1190 -1004Q1190 -968 1180 -937L1062 -561Q1048 -516 1020 -478Q993 -441 956 -414Q919 -387 875 -372Q831 -357 783 -357Q723 -357 670 -380Q616 -403 576 -442Q537 -482 514 -536Q491 -589 491 -649Q491 -699 507 -746Q523 -793 554 -831L800 -1139Q832 -1178 876 -1200Q920 -1222 971 -1222ZM1841 -1222Q1892 -1222 1936 -1200Q1981 -1178 2012 -1139L2257 -831Q2321 -750 2321 -649Q2321 -589 2298 -536Q2275 -482 2236 -442Q2196 -403 2142 -380Q2089 -357 2029 -357Q1981 -357 1937 -372Q1893 -386 1856 -413Q1819 -440 1792 -478Q1765 -515 1750 -561Q1720 -655 1690 -749Q1661 -843 1632 -937Q1622 -968 1622 -1004Q1622 -1049 1640 -1088Q1657 -1128 1686 -1158Q1716 -1188 1756 -1205Q1796 -1222 1841 -1222Z\"/><path fill=\"#FFFFFF\" d=\"M1406 -719Q1480 -719 1546 -690Q1611 -662 1660 -614Q1708 -565 1736 -500Q1765 -434 1765 -360V-72Q1765 2 1736 68Q1708 133 1660 182Q1611 230 1546 258Q1480 287 1406 287Q1332 287 1266 259Q1201 231 1152 182Q1103 133 1075 68Q1047 2 1047 -72V-360Q1047 -434 1076 -500Q1104 -565 1152 -614Q1201 -662 1266 -690Q1332 -719 1406 -719Z\"/><path fill=\"#EE9889\" d=\"M1571 65Q1540 102 1497 123Q1454 144 1406 144Q1358 144 1314 124Q1271 103 1241 65Q1276 56 1306 37Q1335 18 1356 -8Q1378 -35 1391 -68Q1404 -100 1406 -136Q1407 -100 1420 -67Q1433 -34 1455 -8Q1477 18 1506 37Q1536 56 1571 65Z\"/><path fill=\"#000000\" d=\"M939 -1078Q961 -1078 980 -1070Q1000 -1061 1015 -1046Q1030 -1032 1038 -1012Q1047 -993 1047 -971V-827Q1047 -805 1038 -786Q1030 -766 1015 -751Q1000 -736 980 -728Q961 -719 939 -719Q916 -719 896 -728Q877 -736 862 -750Q848 -765 840 -784Q831 -804 831 -827V-971Q831 -993 840 -1013Q848 -1033 863 -1047Q878 -1061 898 -1070Q917 -1078 939 -1078ZM1873 -1078Q1895 -1078 1914 -1070Q1934 -1061 1949 -1047Q1964 -1033 1972 -1013Q1981 -993 1981 -971V-827Q1981 -804 1972 -784Q1964 -765 1950 -750Q1935 -736 1915 -728Q1895 -719 1873 -719Q1851 -719 1832 -728Q1812 -736 1797 -751Q1782 -766 1774 -786Q1765 -805 1765 -827V-971Q1765 -993 1774 -1012Q1782 -1032 1797 -1046Q1812 -1061 1832 -1070Q1851 -1078 1873 -1078ZM1406 -144Q1392 -144 1378 -149Q1365 -154 1355 -165L1190 -360H1622L1457 -165Q1447 -154 1434 -149Q1420 -144 1406 -144Z\"/></path>' },\n  { id:'fox', name:'狐狸', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M1406 431Q1317 431 1238 397Q1160 363 1102 304Q1043 246 1009 168Q975 89 975 0V-72Q975 -101 954 -122Q932 -144 903 -144H303L419 -360H256L543 -935V-1653Q543 -1698 560 -1737Q577 -1776 606 -1806Q636 -1835 675 -1852Q714 -1869 759 -1869Q802 -1869 838 -1854Q873 -1840 905 -1811L1316 -1438H1493L1908 -1813Q1970 -1869 2053 -1869Q2098 -1869 2137 -1852Q2176 -1835 2205 -1806Q2234 -1776 2251 -1737Q2268 -1698 2268 -1653V-935L2556 -360H2393L2509 -144H1909Q1879 -144 1858 -123Q1837 -102 1837 -72V0Q1837 89 1803 168Q1769 246 1710 304Q1652 363 1574 397Q1495 431 1406 431Z\"/><path fill=\"#FFFFFF\" d=\"M2125 -905 2340 -503H2153L2268 -288H1909Q1864 -288 1825 -271Q1786 -254 1756 -224Q1727 -195 1710 -156Q1693 -117 1693 -72V0Q1693 60 1670 112Q1648 164 1609 203Q1570 242 1518 264Q1466 287 1406 287Q1346 287 1294 264Q1241 242 1202 203Q1163 164 1140 112Q1118 60 1118 0V-72Q1118 -117 1101 -156Q1084 -195 1055 -224Q1026 -254 987 -271Q948 -288 903 -288H543L659 -503H472L687 -905Z\"/><path fill=\"#F7630C\" d=\"M2053 -1725Q2083 -1725 2104 -1704Q2125 -1683 2125 -1653V-1626L2028 -1356Q2031 -1345 2039 -1322Q2047 -1299 2058 -1270Q2069 -1240 2080 -1208Q2092 -1177 2102 -1150Q2112 -1124 2118 -1106Q2125 -1087 2125 -1085V-719L1723 -470Q1689 -449 1668 -423Q1648 -397 1638 -368Q1627 -339 1624 -306Q1620 -274 1620 -241Q1620 -217 1621 -192Q1622 -168 1622 -144L1408 -51L1190 -144Q1190 -168 1190 -192Q1191 -216 1191 -240Q1191 -276 1187 -309Q1183 -342 1172 -371Q1161 -400 1141 -425Q1121 -450 1088 -470L687 -719V-1082L794 -1340L687 -1628Q687 -1646 690 -1664Q693 -1681 701 -1694Q709 -1708 723 -1716Q737 -1725 759 -1725Q787 -1725 807 -1706L1261 -1294H1548L2005 -1706Q2025 -1725 2053 -1725Z\"/><path fill=\"#CA5010\" d=\"M1791 -1306Q1791 -1317 1795 -1328Q1799 -1340 1808 -1348L2125 -1635V-1078L1822 -1251Q1808 -1259 1800 -1274Q1791 -1289 1791 -1306ZM687 -1635 1004 -1348Q1013 -1340 1017 -1328Q1021 -1317 1021 -1306Q1021 -1289 1012 -1274Q1003 -1259 989 -1251L687 -1078Z\"/><path fill=\"#000000\" d=\"M1011 -1006Q1033 -1006 1052 -998Q1072 -989 1086 -974Q1101 -960 1110 -940Q1118 -921 1118 -899V-755Q1118 -733 1110 -714Q1101 -694 1086 -679Q1072 -664 1052 -656Q1033 -647 1011 -647Q989 -647 970 -656Q950 -664 935 -679Q920 -694 912 -714Q903 -733 903 -755V-899Q903 -921 912 -941Q920 -961 935 -975Q950 -989 970 -998Q989 -1006 1011 -1006ZM1801 -1006Q1823 -1006 1842 -998Q1862 -989 1877 -975Q1892 -961 1900 -941Q1909 -921 1909 -899V-755Q1909 -733 1900 -714Q1892 -694 1877 -679Q1862 -664 1842 -656Q1823 -647 1801 -647Q1779 -647 1760 -656Q1740 -664 1725 -679Q1710 -694 1702 -714Q1693 -733 1693 -755V-899Q1693 -921 1702 -940Q1710 -960 1725 -974Q1740 -989 1760 -998Q1779 -1006 1801 -1006ZM1406 72Q1392 72 1378 67Q1365 62 1355 51L1190 -144H1622L1457 51Q1447 62 1434 67Q1420 72 1406 72Z\"/></path>' },\n  { id:'bear', name:'小熊', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2556 -1402Q2556 -1289 2510 -1200Q2464 -1112 2383 -1036L2556 -431H2335Q2323 -333 2270 -246Q2217 -159 2138 -101Q2099 -72 2058 -46Q2018 -20 1977 6Q1966 67 1928 117Q1891 167 1834 193Q1799 248 1752 292Q1706 336 1650 367Q1595 398 1533 414Q1471 431 1406 431Q1341 431 1279 414Q1217 398 1162 367Q1106 336 1059 292Q1012 248 978 193Q921 167 884 117Q846 67 835 6Q766 -38 706 -78Q647 -119 600 -168Q554 -217 522 -280Q491 -342 477 -431H256L429 -1036Q348 -1111 302 -1200Q256 -1289 256 -1402Q256 -1498 293 -1583Q330 -1668 394 -1732Q457 -1795 542 -1832Q627 -1869 723 -1869Q817 -1869 902 -1834Q988 -1798 1054 -1732L1060 -1725H1752L1758 -1732Q1824 -1798 1910 -1834Q1995 -1869 2089 -1869Q2185 -1869 2270 -1832Q2355 -1795 2418 -1732Q2482 -1668 2519 -1583Q2556 -1498 2556 -1402Z\"/><path fill=\"#8E562E\" d=\"M2088 -1725Q2155 -1725 2214 -1700Q2273 -1674 2317 -1630Q2361 -1586 2386 -1527Q2412 -1468 2412 -1401Q2412 -1350 2399 -1309Q2386 -1268 2364 -1234Q2341 -1199 2312 -1168Q2283 -1137 2250 -1105L2222 -1077L2365 -575H2197V-503Q2197 -462 2187 -420Q2177 -379 2158 -342Q2140 -304 2112 -272Q2085 -239 2051 -216L1622 72H1190L761 -216Q726 -239 699 -272Q672 -304 654 -342Q635 -379 625 -420Q615 -462 615 -503V-575H447L590 -1077L562 -1105Q529 -1137 500 -1168Q471 -1199 448 -1234Q426 -1268 413 -1309Q400 -1350 400 -1401Q400 -1468 426 -1527Q451 -1586 495 -1630Q539 -1674 598 -1700Q656 -1725 723 -1725Q771 -1725 808 -1714Q845 -1704 878 -1685Q910 -1666 940 -1640Q969 -1613 1001 -1581H1811Q1842 -1613 1872 -1640Q1901 -1666 1934 -1685Q1966 -1704 2004 -1714Q2041 -1725 2088 -1725Z\"/><path fill=\"#F7B189\" d=\"M1406 -934Q1440 -934 1461 -907L1790 -493Q1813 -464 1825 -430Q1837 -396 1837 -359V-36Q1837 -15 1829 4Q1821 23 1807 38Q1793 52 1774 61Q1756 70 1735 71Q1714 120 1680 160Q1646 200 1603 228Q1560 256 1510 272Q1459 287 1406 287Q1353 287 1303 272Q1253 256 1210 228Q1166 199 1132 159Q1098 119 1077 71Q1056 70 1038 61Q1019 52 1005 38Q991 23 983 4Q975 -15 975 -36V-359Q975 -396 987 -430Q999 -464 1022 -493L1351 -907Q1372 -934 1406 -934Z\"/><path fill=\"#AF0D1A\" d=\"M1571 65Q1540 102 1497 123Q1454 144 1406 144Q1358 144 1315 123Q1272 102 1241 65Q1276 56 1306 37Q1335 18 1356 -8Q1378 -35 1391 -68Q1404 -100 1406 -136Q1407 -100 1420 -67Q1433 -34 1455 -8Q1477 18 1506 37Q1536 56 1571 65Z\"/><path fill=\"#000000\" d=\"M1011 -1006Q1033 -1006 1052 -998Q1072 -989 1087 -974Q1102 -959 1110 -940Q1119 -920 1119 -898V-755Q1119 -733 1110 -714Q1102 -694 1087 -679Q1072 -664 1052 -656Q1033 -647 1011 -647Q988 -647 968 -656Q949 -664 934 -678Q920 -693 912 -712Q903 -732 903 -755V-898Q903 -920 912 -940Q920 -960 934 -974Q949 -989 968 -998Q988 -1006 1011 -1006ZM1801 -1006Q1823 -1006 1843 -998Q1863 -989 1878 -974Q1892 -960 1900 -940Q1909 -920 1909 -898V-755Q1909 -732 1900 -712Q1892 -693 1878 -678Q1863 -664 1843 -656Q1823 -647 1801 -647Q1778 -647 1758 -656Q1739 -664 1725 -679Q1711 -694 1702 -714Q1694 -733 1694 -755V-898Q1694 -920 1702 -940Q1711 -959 1725 -974Q1739 -989 1758 -998Q1778 -1006 1801 -1006ZM1406 -144Q1392 -144 1378 -149Q1364 -154 1355 -165L1190 -359H1622L1457 -165Q1448 -154 1434 -149Q1420 -144 1406 -144Z\"/><path fill=\"#F7894A\" d=\"M723 -1581Q758 -1581 785 -1570Q812 -1559 835 -1541Q858 -1523 878 -1501Q899 -1479 922 -1457L668 -1203Q645 -1224 622 -1245Q600 -1266 582 -1290Q565 -1314 554 -1342Q543 -1369 543 -1402Q543 -1439 557 -1472Q571 -1505 596 -1529Q620 -1553 652 -1567Q685 -1581 723 -1581ZM2089 -1581Q2126 -1581 2159 -1567Q2192 -1553 2216 -1529Q2241 -1505 2255 -1472Q2269 -1439 2269 -1402Q2269 -1368 2258 -1341Q2247 -1314 2229 -1290Q2211 -1267 2188 -1246Q2166 -1224 2144 -1203L1890 -1457Q1912 -1479 1933 -1501Q1954 -1523 1977 -1541Q2000 -1559 2027 -1570Q2054 -1581 2089 -1581Z\"/></path>' },\n  { id:'pig', name:'小猪', vb:'210 -1592 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2125 -1222H2268Q2313 -1222 2352 -1205Q2391 -1188 2420 -1158Q2450 -1129 2467 -1090Q2484 -1051 2484 -1006V-854Q2519 -790 2538 -719Q2556 -648 2556 -575Q2556 -502 2538 -432Q2519 -362 2484 -298V431H1625L1797 0H1478V59L1406 131V431H975V-80L658 -216H400V-288H256V-791Q292 -791 328 -790Q364 -790 400 -790Q434 -790 457 -792Q480 -793 498 -798Q517 -804 536 -815Q556 -826 584 -846Q610 -864 636 -882Q661 -899 687 -916V-1222Q711 -1222 734 -1222Q758 -1223 782 -1223Q823 -1223 860 -1219Q896 -1215 929 -1204Q962 -1193 992 -1173Q1022 -1153 1050 -1120Q1153 -1150 1262 -1150H1981Q2054 -1150 2125 -1132Z\"/><path fill=\"#EF6950\" d=\"M1981 -72V-360L2197 -216L1981 287H1837ZM400 -431V-647H472L532 -545L472 -431Z\"/><path fill=\"#EE9889\" d=\"M2340 -813Q2375 -760 2394 -699Q2412 -638 2412 -575Q2412 -489 2380 -410Q2347 -331 2286 -270L2340 -216V287H2197V-72Q2180 -89 2162 -108Q2145 -128 2125 -144Q2107 -158 2082 -168Q2056 -177 2036 -188L1858 -277H1450L1334 -144V0L1262 72V287H1118V-175L687 -360H543V-431H472V-647Q510 -647 548 -662Q586 -676 618 -697L831 -839V-1078Q861 -1078 887 -1067Q913 -1056 932 -1036Q952 -1017 964 -991Q975 -965 975 -935Q1004 -953 1040 -966Q1076 -980 1114 -988Q1152 -997 1190 -1002Q1228 -1006 1262 -1006H1981Q2062 -1006 2135 -978Q2208 -950 2268 -896V-1078Q2298 -1078 2319 -1057Q2340 -1036 2340 -1006Z\"/><path fill=\"#EEC7C2\" d=\"M1334 -360H1909L2125 -144H1334Z\"/><path fill=\"#000000\" d=\"M795 -719Q810 -719 820 -708Q831 -698 831 -683V-611Q831 -596 820 -586Q810 -575 795 -575Q780 -575 770 -586Q759 -596 759 -611V-683Q759 -698 770 -708Q780 -719 795 -719Z\"/></path>' },\n  { id:'koala', name:'考拉', vb:'209 -1916 2394.1 2394.1', svg:\n    '<path fill=\"#000000\" d=\"M1762 -1720Q1819 -1758 1884 -1778Q1949 -1797 2017 -1797H2556Q2556 -1772 2556 -1747Q2557 -1722 2557 -1697Q2557 -1662 2554 -1630Q2551 -1597 2543 -1567Q2535 -1537 2521 -1508Q2507 -1479 2484 -1451V-1330Q2484 -1227 2442 -1135Q2400 -1043 2322 -976Q2350 -910 2378 -844Q2407 -778 2430 -710Q2454 -643 2469 -574Q2484 -504 2484 -431Q2484 -322 2456 -222Q2427 -121 2376 -33Q2324 55 2252 127Q2179 199 2092 250Q2004 302 1903 330Q1802 359 1693 359H1118Q1009 359 908 330Q808 302 720 250Q632 199 560 127Q488 55 436 -33Q385 -121 356 -222Q328 -322 328 -431Q328 -506 342 -576Q357 -645 380 -712Q403 -778 432 -844Q461 -909 490 -976Q412 -1043 370 -1135Q328 -1227 328 -1330V-1451Q305 -1479 290 -1508Q276 -1537 268 -1568Q260 -1598 258 -1630Q255 -1663 255 -1698Q255 -1723 256 -1748Q256 -1772 256 -1797H795Q863 -1797 928 -1778Q993 -1758 1050 -1720Q1134 -1758 1224 -1778Q1314 -1797 1406 -1797Q1498 -1797 1588 -1778Q1678 -1758 1762 -1720Z\"/><path fill=\"#CCCCCC\" d=\"M1778 -1549Q1794 -1547 1828 -1542Q1861 -1537 1903 -1530Q1945 -1524 1990 -1515Q2036 -1506 2075 -1496Q2114 -1487 2142 -1476Q2169 -1465 2175 -1454Q2181 -1443 2182 -1430Q2183 -1416 2183 -1404Q2183 -1310 2170 -1218Q2158 -1125 2142 -1032L2289 -682Q2340 -562 2340 -431Q2340 -297 2289 -180Q2238 -62 2150 26Q2063 114 1945 164Q1827 215 1693 215H1118Q984 215 866 164Q749 114 661 26Q573 -62 522 -180Q472 -297 472 -431Q472 -499 485 -560Q498 -621 524 -684L669 -1032Q658 -1113 650 -1194Q642 -1275 642 -1357Q642 -1378 644 -1399Q645 -1420 653 -1440Q657 -1449 676 -1459Q695 -1469 723 -1478Q751 -1487 784 -1496Q817 -1504 848 -1512Q880 -1519 906 -1524Q932 -1529 946 -1532Q949 -1532 962 -1534Q975 -1536 990 -1539Q1005 -1542 1018 -1545Q1031 -1548 1033 -1549Q1057 -1560 1080 -1573Q1102 -1586 1126 -1596Q1193 -1625 1264 -1639Q1334 -1653 1406 -1653Q1505 -1653 1599 -1626Q1693 -1600 1778 -1549Z\"/><path fill=\"#FFFFFF\" d=\"M1550 -572Q1611 -565 1664 -537Q1716 -509 1754 -466Q1793 -424 1815 -368Q1837 -313 1837 -252Q1837 -185 1812 -126Q1786 -67 1742 -23Q1698 21 1640 46Q1581 72 1514 72H1298Q1231 72 1172 46Q1114 21 1070 -23Q1026 -67 1000 -126Q975 -185 975 -252Q975 -313 997 -368Q1019 -424 1058 -466Q1096 -509 1148 -537Q1201 -565 1262 -572V-1150Q1262 -1180 1274 -1206Q1285 -1232 1304 -1252Q1324 -1271 1350 -1282Q1376 -1294 1406 -1294Q1436 -1294 1462 -1282Q1488 -1271 1508 -1252Q1527 -1232 1538 -1206Q1550 -1180 1550 -1150Z\"/><path fill=\"#757575\" d=\"M1406 -863Q1451 -863 1490 -846Q1529 -829 1558 -800Q1588 -770 1605 -731Q1622 -692 1622 -647V-418L1537 -221Q1525 -210 1508 -204Q1490 -198 1470 -195Q1450 -192 1430 -192Q1411 -191 1396 -191Q1382 -191 1366 -192Q1350 -192 1334 -194Q1318 -197 1303 -202Q1288 -207 1277 -216L1190 -418V-647Q1190 -692 1207 -731Q1224 -770 1254 -800Q1283 -829 1322 -846Q1361 -863 1406 -863ZM795 -1653Q863 -1653 925 -1626Q987 -1600 1033 -1549Q1006 -1532 979 -1513Q952 -1494 929 -1472Q925 -1469 924 -1466Q922 -1463 917 -1461L719 -1377V-1164L669 -1032Q624 -1051 588 -1082Q551 -1112 526 -1151Q500 -1190 486 -1236Q472 -1281 472 -1330V-1510Q440 -1536 420 -1574Q400 -1611 400 -1653ZM2017 -1653H2412Q2412 -1611 2392 -1574Q2372 -1536 2340 -1510V-1330Q2340 -1281 2326 -1236Q2312 -1190 2286 -1151Q2261 -1112 2224 -1082Q2188 -1051 2143 -1032L2087 -1164L2122 -1416L1894 -1461Q1840 -1512 1779 -1549Q1825 -1600 1887 -1626Q1949 -1653 2017 -1653Z\"/><path fill=\"#EE9889\" d=\"M2087 -1164Q2068 -1209 2049 -1248Q2030 -1287 2008 -1323Q1985 -1359 1958 -1393Q1930 -1427 1894 -1461Q1919 -1484 1951 -1497Q1983 -1510 2017 -1510H2197V-1330Q2197 -1276 2167 -1231Q2137 -1186 2087 -1164ZM725 -1164Q675 -1186 645 -1231Q615 -1276 615 -1330V-1510H795Q830 -1510 861 -1497Q892 -1484 918 -1461Q882 -1427 854 -1393Q827 -1359 804 -1323Q782 -1287 763 -1248Q744 -1209 725 -1164Z\"/><path fill=\"#000000\" d=\"M939 -935Q961 -935 980 -926Q1000 -918 1015 -903Q1030 -888 1038 -868Q1047 -849 1047 -827V-683Q1047 -661 1038 -642Q1030 -622 1015 -607Q1000 -592 980 -584Q961 -575 939 -575Q916 -575 896 -584Q877 -592 862 -606Q848 -621 840 -640Q831 -660 831 -683V-827Q831 -849 840 -868Q848 -888 863 -903Q878 -918 898 -926Q917 -935 939 -935ZM1873 -935Q1895 -935 1914 -926Q1934 -918 1949 -903Q1964 -888 1972 -868Q1981 -849 1981 -827V-683Q1981 -660 1972 -640Q1964 -621 1950 -606Q1935 -592 1915 -584Q1895 -575 1873 -575Q1851 -575 1832 -584Q1812 -592 1797 -607Q1782 -622 1774 -642Q1765 -661 1765 -683V-827Q1765 -849 1774 -868Q1782 -888 1797 -903Q1812 -918 1832 -926Q1851 -935 1873 -935ZM1190 -418 1338 -244Q1351 -230 1369 -223Q1387 -216 1406 -216Q1425 -216 1443 -223Q1461 -230 1474 -244L1622 -418V-360Q1622 -315 1605 -276Q1588 -237 1558 -208Q1529 -178 1490 -161Q1451 -144 1406 -144Q1361 -144 1322 -161Q1283 -178 1254 -208Q1224 -237 1207 -276Q1190 -315 1190 -360Z\"/></path>' },\n  { id:'tiger', name:'老虎', vb:'210 -1555.5 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2335 -574Q2341 -575 2348 -576Q2354 -576 2360 -576Q2400 -576 2436 -560Q2471 -544 2498 -517Q2525 -490 2540 -454Q2556 -418 2556 -378V-306Q2556 -241 2534 -182Q2513 -122 2474 -74Q2436 -25 2384 10Q2331 45 2268 61V177L2142 431H1334V215Q1334 181 1345 150Q1356 118 1375 92Q1394 65 1420 44Q1447 24 1478 12V-72H1357L1141 431H687V215Q687 181 698 150Q709 118 728 92Q747 65 774 44Q800 24 831 12V-228L700 -360H508Q456 -360 410 -380Q364 -399 330 -433Q296 -467 276 -513Q256 -559 256 -611V-779L442 -964Q492 -1013 556 -1046Q620 -1078 691 -1078Q726 -1113 772 -1132Q817 -1150 867 -1150Q917 -1150 962 -1132Q1008 -1113 1043 -1078H1118Q1203 -1078 1278 -1040Q1354 -1002 1405 -935H1909Q1988 -935 2060 -908Q2131 -880 2188 -832Q2245 -784 2284 -718Q2322 -652 2335 -574Z\"/><path fill=\"#DA3B01\" d=\"M1622 144V-288H1981L1693 287H1478V215Q1478 191 1487 177Q1496 163 1510 156Q1525 148 1543 146Q1561 143 1580 143Q1591 143 1602 144Q1612 144 1622 144Z\"/><path fill=\"#F7630C\" d=\"M2358 -431Q2376 -431 2387 -424Q2398 -417 2404 -406Q2409 -394 2411 -380Q2413 -366 2413 -351Q2413 -340 2412 -328Q2412 -317 2412 -306Q2412 -258 2394 -216Q2375 -173 2344 -141Q2312 -109 2270 -90Q2227 -72 2179 -72Q2165 -72 2152 -74Q2139 -76 2125 -79V144L2053 287H1837V215Q1837 191 1846 177Q1856 163 1871 156Q1886 148 1905 146Q1924 143 1944 143Q1956 143 1968 144Q1979 144 1989 144L1829 -216L1756 -266H1333L1262 -216L1047 287H831V215Q831 191 840 176Q849 162 864 155Q879 148 898 146Q917 144 936 144H975V-288Q964 -299 944 -318Q925 -337 901 -360Q877 -383 852 -408Q826 -432 804 -454Q782 -477 766 -495Q750 -513 745 -523Q742 -522 733 -519Q724 -516 714 -512Q704 -509 696 -506Q687 -503 687 -503H508L400 -719L543 -863Q555 -876 572 -888Q590 -901 609 -912Q628 -922 648 -928Q669 -935 687 -935H750L758 -943Q781 -967 806 -986Q830 -1006 867 -1006Q901 -1006 929 -986Q957 -967 968 -935H1118L1192 -787Q1246 -789 1299 -790Q1352 -791 1406 -791L1492 -731L1622 -791H1693L1782 -731L1909 -791Q1969 -791 2022 -768Q2074 -746 2113 -707Q2152 -668 2174 -616Q2197 -563 2197 -503Q2197 -451 2178 -402Q2159 -354 2125 -315V-193Q2153 -180 2179 -180Q2205 -180 2228 -190Q2251 -200 2268 -217Q2285 -234 2294 -257Q2304 -280 2304 -306Q2304 -317 2304 -328Q2303 -340 2303 -351Q2303 -365 2305 -380Q2307 -394 2312 -406Q2318 -417 2329 -424Q2340 -431 2358 -431Z\"/><path fill=\"#000000\" d=\"M651 -863Q666 -863 676 -852Q687 -842 687 -827V-755Q687 -740 676 -730Q666 -719 651 -719Q636 -719 626 -730Q615 -740 615 -755V-827Q615 -842 626 -852Q636 -863 651 -863Z\"/><path fill=\"#CA5010\" d=\"M806 -888Q819 -901 833 -918Q847 -934 867 -934Q881 -934 892 -923Q902 -912 902 -898Q902 -879 885 -864Q868 -849 856 -837Z\"/><path fill=\"#FFFFFF\" d=\"M1765 -360 1829 -216H1262V-360ZM400 -647Q402 -647 403 -648L411 -652Q424 -659 444 -670Q463 -680 482 -690Q502 -699 518 -706Q535 -713 542 -713Q544 -713 552 -710Q559 -706 561 -705Q586 -691 600 -666Q615 -640 615 -611Q615 -589 606 -570Q598 -550 584 -535Q569 -520 550 -512Q530 -503 508 -503Q486 -503 466 -512Q447 -520 432 -535Q417 -550 408 -570Q400 -589 400 -611ZM759 -503H687L975 -791V-719Q975 -674 958 -635Q941 -596 912 -566Q882 -537 843 -520Q804 -503 759 -503Z\"/><path fill=\"#383838\" d=\"M1118 -935Q1152 -935 1184 -924Q1215 -913 1242 -894Q1268 -875 1288 -848Q1309 -822 1321 -791L1118 -431ZM1406 -431V-791H1622ZM1693 -791H1909L1693 -431ZM400 -719H508Q517 -719 526 -717Q534 -715 542 -713Q540 -685 520 -666Q500 -647 472 -647H400Z\"/></path>' },\n  { id:'lion', name:'狮子', vb:'210 -1914.5 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2126 -1868Q2216 -1868 2294 -1834Q2372 -1801 2430 -1742Q2489 -1684 2522 -1606Q2556 -1528 2556 -1438Q2556 -1366 2533 -1298Q2510 -1230 2465 -1173Q2510 -1084 2533 -988Q2556 -891 2556 -791V215Q2532 215 2508 216Q2484 216 2460 216Q2412 216 2364 212Q2316 209 2268 197V431H2199Q2140 431 2089 428Q2038 425 1990 415Q1942 405 1896 385Q1849 365 1799 330Q1748 378 1684 404Q1620 431 1550 431H1262Q1192 431 1128 404Q1063 378 1012 330Q962 365 915 385Q868 405 820 415Q772 425 721 428Q670 431 611 431H543V197Q496 209 448 212Q400 216 352 216Q328 216 304 216Q280 215 256 215V-791Q256 -891 280 -987Q303 -1083 346 -1173Q301 -1230 278 -1298Q256 -1365 256 -1437Q256 -1527 290 -1606Q323 -1684 381 -1742Q439 -1801 518 -1834Q596 -1868 686 -1868Q749 -1868 810 -1850Q870 -1832 923 -1797H1889Q1942 -1832 2002 -1850Q2063 -1868 2126 -1868Z\"/><path fill=\"#8E562E\" d=\"M1978 -1654Q2010 -1654 2054 -1650Q2097 -1647 2140 -1638Q2184 -1629 2222 -1613Q2260 -1597 2282 -1571Q2305 -1543 2312 -1514Q2320 -1486 2320 -1451Q2320 -1394 2305 -1334Q2290 -1274 2268 -1221Q2301 -1178 2328 -1126Q2355 -1073 2374 -1016Q2392 -960 2402 -902Q2412 -844 2412 -790V72Q2331 72 2258 44Q2185 16 2125 -38V288Q2036 288 1958 254Q1879 220 1820 162Q1761 103 1727 24Q1693 -54 1693 -143H1118Q1118 -54 1084 24Q1050 103 992 162Q933 220 854 254Q776 288 687 288V-38Q627 16 554 44Q481 72 400 72V-790Q400 -849 408 -900Q417 -952 433 -1000Q449 -1048 472 -1096Q494 -1143 523 -1193Q524 -1233 524 -1277Q525 -1321 530 -1364Q535 -1408 548 -1448Q560 -1489 585 -1522Q605 -1549 632 -1568Q659 -1588 690 -1602Q720 -1617 752 -1627Q784 -1637 816 -1644Q831 -1647 846 -1650Q861 -1653 877 -1653Q1154 -1653 1428 -1654Q1701 -1654 1978 -1654Z\"/><path fill=\"#FFB900\" d=\"M1765 -1581Q1799 -1581 1820 -1570Q1841 -1559 1867 -1539Q1907 -1508 1944 -1472Q1980 -1435 2016 -1400Q2077 -1340 2124 -1269Q2171 -1198 2203 -1120Q2235 -1043 2252 -960Q2269 -876 2269 -790Q2269 -671 2238 -561Q2207 -451 2151 -355Q2095 -259 2016 -180Q1937 -101 1841 -45Q1745 11 1635 42Q1525 73 1406 73Q1287 73 1177 42Q1067 11 971 -45Q875 -101 796 -180Q717 -259 661 -355Q605 -451 574 -561Q543 -671 543 -790Q543 -964 608 -1121Q673 -1278 796 -1400Q832 -1435 868 -1471Q905 -1507 945 -1539Q958 -1549 969 -1557Q980 -1565 991 -1570Q1002 -1575 1016 -1578Q1029 -1581 1046 -1581Q1104 -1581 1148 -1539L1406 -1293L1664 -1539Q1708 -1581 1765 -1581ZM1935 -1653Q1974 -1688 2023 -1706Q2072 -1724 2125 -1724Q2184 -1724 2236 -1702Q2289 -1679 2328 -1640Q2367 -1601 2390 -1548Q2412 -1496 2412 -1437Q2412 -1396 2403 -1363Q2394 -1330 2378 -1302Q2361 -1273 2338 -1247Q2316 -1221 2288 -1194Q2268 -1224 2246 -1252Q2223 -1280 2201 -1309L2189 -1484L2024 -1538ZM524 -1194Q496 -1221 474 -1247Q451 -1273 434 -1302Q418 -1330 409 -1363Q400 -1396 400 -1437Q400 -1496 422 -1548Q445 -1601 484 -1640Q523 -1679 576 -1702Q628 -1724 687 -1724Q740 -1724 789 -1706Q838 -1688 877 -1653L789 -1538L619 -1492L611 -1309Q589 -1280 566 -1252Q544 -1224 524 -1194Z\"/><path fill=\"#D48C00\" d=\"M612 -1309Q581 -1337 562 -1365Q543 -1393 543 -1437Q543 -1467 554 -1493Q566 -1519 586 -1538Q605 -1558 631 -1570Q657 -1581 687 -1581Q716 -1581 742 -1570Q769 -1559 789 -1539ZM2200 -1309 2023 -1539Q2043 -1559 2070 -1570Q2096 -1581 2125 -1581Q2155 -1581 2181 -1570Q2207 -1558 2226 -1538Q2246 -1519 2257 -1493Q2268 -1467 2268 -1437Q2268 -1393 2249 -1366Q2230 -1338 2200 -1309Z\"/><path fill=\"#FFFFFF\" d=\"M1981 -1221Q2011 -1221 2037 -1210Q2063 -1199 2082 -1180Q2102 -1160 2114 -1134Q2125 -1108 2125 -1078V-790Q2125 -732 2085 -692L1879 -486Q1927 -441 1954 -379Q1981 -317 1981 -251Q1981 -200 1965 -153Q1949 -106 1920 -66Q1892 -26 1852 4Q1813 35 1765 52V72Q1765 117 1748 156Q1731 195 1702 224Q1673 254 1634 271Q1595 288 1550 288H1262Q1217 288 1178 271Q1139 254 1110 224Q1081 195 1064 156Q1047 117 1047 72V52Q999 35 959 4Q919 -26 890 -66Q862 -105 846 -152Q831 -200 831 -251Q831 -317 858 -379Q885 -441 933 -486L727 -692Q687 -732 687 -790V-1078Q687 -1108 698 -1134Q710 -1160 730 -1180Q749 -1199 775 -1210Q801 -1221 831 -1221H1118V-431L1397 -331L1693 -431V-1221Z\"/><path fill=\"#F7630C\" d=\"M1406 -143Q1387 -143 1368 -150Q1350 -157 1338 -171L1118 -431H1693L1474 -171Q1462 -157 1444 -150Q1425 -143 1406 -143Z\"/><path fill=\"#000000\" d=\"M1873 -1078Q1895 -1078 1914 -1070Q1934 -1061 1949 -1046Q1964 -1031 1972 -1012Q1981 -992 1981 -970V-826Q1981 -804 1972 -784Q1964 -765 1949 -750Q1934 -735 1914 -726Q1895 -718 1873 -718Q1851 -718 1832 -726Q1812 -735 1797 -750Q1782 -765 1774 -784Q1765 -804 1765 -826V-970Q1765 -992 1774 -1012Q1782 -1031 1797 -1046Q1812 -1061 1832 -1070Q1851 -1078 1873 -1078ZM1406 -50Q1443 -4 1494 26Q1544 56 1601 67Q1561 104 1510 124Q1460 144 1406 144Q1352 144 1302 124Q1251 104 1211 67Q1268 56 1318 26Q1369 -4 1406 -50ZM939 -1078Q961 -1078 980 -1070Q1000 -1061 1015 -1046Q1030 -1031 1038 -1012Q1047 -992 1047 -970V-826Q1047 -804 1038 -784Q1030 -765 1015 -750Q1000 -735 980 -726Q961 -718 939 -718Q917 -718 898 -726Q878 -735 863 -750Q848 -765 840 -784Q831 -804 831 -826V-970Q831 -992 840 -1012Q848 -1031 863 -1046Q878 -1061 898 -1070Q917 -1078 939 -1078Z\"/></path>' },\n  { id:'monkey', name:'猴子', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2556 -647V-72Q2556 32 2516 124Q2477 215 2408 284Q2340 352 2248 392Q2157 431 2053 431H687Q642 431 603 414Q564 397 535 368Q506 338 489 299Q472 260 472 215V-7Q472 -55 482 -103Q491 -151 508 -198Q525 -244 548 -288Q570 -332 596 -371L757 -612Q729 -628 704 -647Q680 -666 657 -689L400 -947Q368 -959 342 -980Q315 -1000 296 -1026Q277 -1052 266 -1084Q256 -1115 256 -1150V-1294Q256 -1336 271 -1374Q286 -1411 313 -1440Q340 -1469 376 -1488Q412 -1506 454 -1509Q491 -1591 549 -1658Q607 -1724 680 -1771Q752 -1818 836 -1844Q921 -1869 1011 -1869Q1101 -1869 1186 -1844Q1270 -1818 1342 -1771Q1415 -1724 1473 -1658Q1531 -1591 1568 -1509Q1599 -1506 1626 -1496Q1636 -1575 1674 -1644Q1712 -1712 1770 -1762Q1827 -1812 1900 -1840Q1973 -1869 2053 -1869Q2142 -1869 2220 -1835Q2299 -1801 2358 -1742Q2416 -1684 2450 -1606Q2484 -1527 2484 -1438Q2484 -1393 2467 -1354Q2450 -1315 2420 -1286Q2391 -1256 2352 -1239Q2313 -1222 2268 -1222Q2328 -1163 2380 -1098Q2433 -1034 2472 -962Q2511 -891 2534 -812Q2556 -734 2556 -647Z\"/><path fill=\"#613D30\" d=\"M2412 -647V-72Q2412 2 2384 68Q2355 133 2306 182Q2258 230 2192 258Q2127 287 2053 287H1406V-144Q1406 -184 1420 -220Q1434 -255 1458 -284Q1483 -312 1516 -331Q1550 -350 1589 -356L1358 -587L945 -174Q933 -162 923 -144L807 -97L643 -144Q668 -220 715 -290L965 -664Q969 -670 972 -676Q976 -682 981 -688Q916 -693 860 -720Q805 -746 759 -791L543 -1006V-1078L461 -1187L543 -1258Q543 -1355 580 -1440Q617 -1525 680 -1588Q744 -1652 829 -1688Q914 -1725 1011 -1725Q1108 -1725 1193 -1688Q1278 -1652 1342 -1588Q1405 -1525 1442 -1440Q1478 -1355 1478 -1258L1518 -1199L1495 -1136Q1634 -1113 1758 -1052Q1882 -991 1982 -900Q2083 -809 2156 -692Q2230 -575 2268 -439V-647Q2268 -694 2254 -740Q2241 -786 2218 -828Q2195 -871 2165 -910Q2135 -949 2103 -981L1844 -1240Q1802 -1282 1784 -1331Q1765 -1380 1765 -1438Q1765 -1496 1788 -1548Q1811 -1601 1850 -1640Q1890 -1679 1942 -1702Q1994 -1725 2053 -1725Q2112 -1725 2164 -1702Q2217 -1680 2256 -1641Q2295 -1602 2318 -1550Q2340 -1497 2340 -1438Q2340 -1408 2319 -1387Q2298 -1366 2268 -1366Q2239 -1366 2218 -1388Q2197 -1409 2197 -1438Q2197 -1468 2186 -1494Q2174 -1520 2154 -1540Q2135 -1559 2109 -1570Q2083 -1581 2053 -1581Q2023 -1581 1997 -1570Q1971 -1559 1952 -1540Q1932 -1520 1920 -1494Q1909 -1468 1909 -1438Q1909 -1409 1917 -1386Q1925 -1363 1946 -1342L2203 -1084Q2246 -1040 2284 -990Q2322 -940 2350 -885Q2379 -830 2396 -770Q2412 -710 2412 -647Z\"/><path fill=\"#F7B189\" d=\"M831 -1040Q807 -1063 782 -1086Q756 -1109 735 -1136Q714 -1162 700 -1192Q687 -1222 687 -1258Q687 -1295 701 -1328Q715 -1361 740 -1386Q764 -1410 796 -1424Q829 -1438 867 -1438H1154Q1191 -1438 1224 -1424Q1257 -1410 1282 -1386Q1306 -1361 1320 -1328Q1334 -1295 1334 -1258Q1334 -1221 1319 -1188Q1304 -1154 1278 -1128L1190 -1040V-737Q1108 -688 1010 -688Q914 -688 831 -737ZM903 144Q913 144 923 144Q933 143 943 143Q962 143 980 146Q999 148 1014 156Q1029 163 1038 177Q1047 191 1047 215Q1047 244 1026 266Q1004 287 975 287H687Q657 287 636 266Q615 245 615 215V0Q615 -37 623 -73Q631 -109 643 -144H923Q914 -127 908 -109Q903 -91 903 -72ZM1550 72Q1595 72 1634 89Q1673 106 1702 135Q1731 164 1748 203Q1765 242 1765 287H1190Q1161 287 1140 266Q1118 244 1118 215Q1118 191 1128 177Q1137 163 1153 156Q1169 148 1188 146Q1207 143 1227 143Q1238 143 1248 144Q1259 144 1269 144Q1280 112 1308 92Q1335 72 1370 72ZM400 -1294Q400 -1324 421 -1345Q442 -1366 472 -1366H556Q547 -1325 544 -1285Q542 -1245 542 -1203Q542 -1171 542 -1140Q543 -1110 543 -1078H472Q442 -1078 421 -1099Q400 -1120 400 -1150ZM1478 -1078Q1478 -1113 1480 -1146Q1481 -1180 1481 -1215Q1481 -1253 1478 -1291Q1475 -1329 1465 -1366H1550Q1579 -1366 1600 -1344Q1622 -1323 1622 -1294V-1150Q1622 -1121 1600 -1100Q1579 -1078 1550 -1078Z\"/><path fill=\"#000000\" d=\"M903 -1294V-1222Q903 -1192 882 -1171Q861 -1150 831 -1150Q801 -1150 780 -1171Q759 -1192 759 -1222V-1294Q759 -1324 780 -1345Q801 -1366 831 -1366Q861 -1366 882 -1345Q903 -1324 903 -1294ZM1190 -1366Q1220 -1366 1241 -1345Q1262 -1324 1262 -1294V-1222Q1262 -1192 1241 -1171Q1220 -1150 1190 -1150Q1161 -1150 1140 -1172Q1118 -1193 1118 -1222V-1294Q1118 -1323 1140 -1344Q1161 -1366 1190 -1366ZM1011 -827Q988 -827 968 -836Q949 -844 934 -858Q920 -873 912 -892Q903 -912 903 -935H1118Q1118 -913 1110 -894Q1101 -874 1086 -859Q1072 -844 1052 -836Q1033 -827 1011 -827Z\"/><path fill=\"#CA5010\" d=\"M903 -1078H1118Q1118 -1049 1097 -1028Q1076 -1006 1047 -1006H975Q946 -1006 924 -1028Q903 -1049 903 -1078Z\"/></path>' },\n  { id:'frog', name:'青蛙', vb:'209 -1915.5 2393 2393', svg:\n    '<path fill=\"#000000\" d=\"M1406 287Q1261 287 1112 254Q963 222 824 160Q685 99 562 10Q439 -80 347 -194Q319 -228 301 -259Q283 -290 273 -322Q263 -353 259 -388Q255 -423 255 -467Q255 -532 258 -578Q261 -625 268 -660Q275 -695 288 -724Q301 -752 321 -782Q341 -812 370 -848Q398 -884 436 -935Q413 -989 406 -1044Q399 -1098 399 -1157Q399 -1183 400 -1208Q400 -1232 400 -1258Q400 -1355 436 -1440Q473 -1525 536 -1588Q600 -1652 685 -1688Q770 -1725 867 -1725Q937 -1725 1003 -1704Q1069 -1684 1125 -1646Q1181 -1609 1226 -1556Q1270 -1503 1297 -1438H1515Q1542 -1503 1586 -1556Q1631 -1609 1687 -1646Q1743 -1684 1809 -1704Q1875 -1725 1945 -1725Q2042 -1725 2127 -1688Q2212 -1652 2276 -1588Q2339 -1525 2376 -1440Q2412 -1355 2412 -1258V-1114Q2412 -1020 2376 -935Q2408 -893 2440 -852Q2472 -812 2498 -769Q2524 -726 2540 -678Q2556 -631 2556 -575V-431Q2556 -364 2532 -302Q2507 -240 2463 -189Q2365 -76 2244 12Q2123 101 1986 162Q1850 223 1702 255Q1555 287 1406 287Z\"/><path fill=\"#73AA24\" d=\"M2205 -923 2374 -697Q2394 -670 2403 -639Q2412 -608 2412 -575Q2389 -546 2366 -515Q2344 -484 2318 -458Q2309 -450 2300 -444Q2292 -437 2282 -430L2278 -427Q2247 -404 2219 -378Q2191 -351 2165 -323Q2109 -265 2062 -224Q2014 -184 1968 -156Q1921 -129 1874 -112Q1828 -96 1774 -88Q1721 -79 1658 -76Q1596 -74 1519 -74H1401Q1280 -74 1170 -80Q1061 -87 960 -116Q858 -144 762 -202Q667 -260 575 -362Q556 -383 540 -406Q524 -428 506 -449L400 -575Q400 -605 409 -638Q418 -672 437 -697L607 -923Q566 -978 554 -1034Q542 -1090 542 -1157Q542 -1183 542 -1208Q543 -1232 543 -1258Q543 -1325 568 -1384Q594 -1442 638 -1486Q682 -1530 741 -1556Q800 -1581 867 -1581Q928 -1581 984 -1559Q1039 -1537 1082 -1498Q1124 -1460 1152 -1408Q1180 -1355 1187 -1294Q1191 -1283 1198 -1268Q1205 -1253 1214 -1240Q1224 -1226 1236 -1217Q1247 -1208 1261 -1208Q1274 -1208 1286 -1218Q1298 -1227 1308 -1240Q1317 -1254 1324 -1268Q1331 -1283 1334 -1294H1478Q1481 -1281 1487 -1268Q1493 -1254 1502 -1242Q1511 -1231 1523 -1224Q1535 -1216 1550 -1216Q1565 -1216 1576 -1224Q1588 -1231 1597 -1242Q1606 -1254 1612 -1268Q1618 -1282 1621 -1294H1625Q1632 -1355 1660 -1408Q1687 -1460 1730 -1498Q1773 -1537 1828 -1559Q1883 -1581 1945 -1581Q2012 -1581 2070 -1556Q2129 -1530 2173 -1486Q2217 -1442 2242 -1384Q2268 -1325 2268 -1258Q2268 -1232 2268 -1208Q2269 -1183 2269 -1157Q2269 -1091 2257 -1034Q2245 -977 2205 -923Z\"/><path fill=\"#FFB900\" d=\"M1945 -1438Q1982 -1438 2015 -1424Q2048 -1410 2072 -1386Q2097 -1361 2111 -1328Q2125 -1295 2125 -1258V-1114Q2125 -1077 2111 -1044Q2097 -1012 2072 -988Q2048 -963 2015 -949Q1982 -935 1945 -935Q1908 -935 1875 -949Q1842 -963 1818 -988Q1793 -1012 1779 -1044Q1765 -1077 1765 -1114V-1258Q1765 -1295 1779 -1328Q1793 -1361 1818 -1386Q1842 -1410 1874 -1424Q1907 -1438 1945 -1438ZM867 -1438Q904 -1438 937 -1424Q970 -1410 994 -1386Q1019 -1361 1033 -1328Q1047 -1295 1047 -1258V-1114Q1047 -1077 1033 -1044Q1019 -1012 994 -988Q970 -963 937 -949Q904 -935 867 -935Q830 -935 797 -949Q764 -963 740 -988Q715 -1012 701 -1044Q687 -1077 687 -1114V-1258Q687 -1295 701 -1328Q715 -1361 740 -1386Q764 -1410 796 -1424Q829 -1438 867 -1438Z\"/><path fill=\"#000000\" d=\"M1945 -1366Q1967 -1366 1987 -1358Q2007 -1349 2022 -1334Q2036 -1320 2044 -1300Q2053 -1280 2053 -1258V-1114Q2053 -1092 2044 -1072Q2036 -1053 2021 -1038Q2006 -1023 1986 -1014Q1967 -1006 1945 -1006Q1923 -1006 1904 -1014Q1884 -1023 1869 -1038Q1854 -1053 1846 -1072Q1837 -1092 1837 -1114V-1258Q1837 -1280 1846 -1300Q1854 -1320 1868 -1334Q1883 -1349 1902 -1358Q1922 -1366 1945 -1366ZM1622 -791Q1651 -791 1672 -770Q1693 -748 1693 -719V-647Q1693 -618 1672 -596Q1651 -575 1622 -575Q1592 -575 1571 -596Q1550 -617 1550 -647V-719Q1550 -749 1571 -770Q1592 -791 1622 -791ZM867 -1366Q889 -1366 908 -1358Q928 -1349 943 -1334Q958 -1319 966 -1300Q975 -1280 975 -1258V-1114Q975 -1092 966 -1072Q958 -1053 943 -1038Q928 -1023 908 -1014Q889 -1006 867 -1006Q845 -1006 826 -1014Q806 -1023 791 -1038Q776 -1053 768 -1072Q759 -1092 759 -1114V-1258Q759 -1280 768 -1300Q776 -1320 790 -1334Q805 -1349 824 -1358Q844 -1366 867 -1366ZM1190 -791Q1220 -791 1241 -770Q1262 -749 1262 -719V-647Q1262 -617 1241 -596Q1220 -575 1190 -575Q1161 -575 1140 -596Q1118 -618 1118 -647V-719Q1118 -748 1140 -770Q1161 -791 1190 -791Z\"/><path fill=\"#BAD80A\" d=\"M2412 -575V-431Q2412 -385 2395 -348Q2378 -312 2348 -278Q2259 -177 2151 -98Q2043 -20 1922 34Q1801 88 1670 116Q1540 144 1406 144Q1272 144 1142 116Q1011 88 890 34Q769 -20 660 -98Q552 -177 464 -278Q435 -312 418 -348Q400 -385 400 -431V-575H579Q621 -575 652 -560Q683 -544 712 -515L956 -268Q1007 -216 1083 -216H1729Q1805 -216 1856 -268L2100 -515Q2129 -544 2160 -560Q2191 -575 2233 -575ZM1262 -863Q1232 -863 1211 -884Q1190 -905 1190 -935V-1294H1334V-935Q1334 -905 1313 -884Q1292 -863 1262 -863ZM1550 -863Q1520 -863 1499 -884Q1478 -905 1478 -935V-1294H1622V-935Q1622 -906 1600 -884Q1579 -863 1550 -863Z\"/></path>' },\n  { id:'penguin', name:'企鹅', vb:'66 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2268 -647V-357L1837 -542V-144Q1837 -34 1810 71Q1843 100 1863 131Q1883 162 1894 195Q1904 228 1907 263Q1910 298 1910 335Q1910 358 1910 382Q1909 406 1909 431H615Q615 407 614 383Q614 359 614 335Q614 295 618 259Q622 223 633 190Q644 158 664 128Q683 99 715 71Q701 18 694 -36Q687 -90 687 -144V-542L256 -357V-647Q256 -728 288 -794Q321 -860 378 -916L831 -1355V-1438H472V-1581Q472 -1640 495 -1692Q518 -1745 557 -1784Q596 -1823 648 -1846Q700 -1869 759 -1869H1262Q1360 -1869 1440 -1832Q1519 -1796 1576 -1733Q1632 -1670 1662 -1586Q1693 -1502 1693 -1408V-1355L2146 -916Q2203 -860 2236 -794Q2268 -728 2268 -647Z\"/><path fill=\"#F7630C\" d=\"M615 -1581Q615 -1611 626 -1637Q638 -1663 658 -1682Q677 -1702 703 -1714Q729 -1725 759 -1725H1262V-1438H975Q975 -1468 964 -1494Q952 -1520 932 -1540Q913 -1559 887 -1570Q861 -1581 831 -1581Z\"/><path fill=\"#383838\" d=\"M2125 -575 1693 -760V-144Q1693 -47 1668 47Q1642 141 1591 224L1543 261L1447 215H1071L976 257Q962 244 948 232Q933 219 922 204Q916 196 912 186Q908 176 903 167Q868 93 850 15Q831 -63 831 -144V-760L400 -575V-608Q400 -642 402 -668Q405 -695 413 -718Q421 -742 436 -764Q451 -786 476 -810L975 -1294V-1438Q975 -1497 998 -1550Q1020 -1602 1059 -1641Q1098 -1680 1150 -1702Q1203 -1725 1262 -1725Q1321 -1725 1374 -1702Q1426 -1679 1465 -1640Q1504 -1601 1527 -1549Q1550 -1497 1550 -1438V-1294L2049 -810Q2077 -783 2092 -759Q2108 -735 2115 -710Q2122 -686 2124 -659Q2125 -632 2125 -599Z\"/><path fill=\"#CCCCCC\" d=\"M1154 -1653Q1169 -1653 1180 -1642Q1190 -1632 1190 -1617V-1545Q1190 -1531 1179 -1520Q1168 -1510 1154 -1510Q1140 -1510 1129 -1520Q1118 -1531 1118 -1545V-1617Q1118 -1631 1129 -1642Q1140 -1653 1154 -1653Z\"/><path fill=\"#FFFFFF\" d=\"M1254 -1066Q1332 -1066 1388 -1038Q1444 -1011 1480 -964Q1516 -916 1533 -853Q1550 -790 1550 -719V218Q1543 220 1526 226Q1508 232 1484 240Q1461 248 1436 256Q1410 264 1388 271Q1366 278 1351 282Q1336 287 1334 287H1192Q1191 287 1176 282Q1161 277 1139 270Q1117 262 1091 252Q1065 243 1042 235Q1018 227 1000 220Q981 214 975 212V-719Q975 -785 990 -848Q1006 -910 1040 -958Q1074 -1007 1126 -1036Q1179 -1066 1254 -1066Z\"/><path fill=\"#FFB900\" d=\"M1262 -1150Q1321 -1150 1374 -1127Q1426 -1104 1465 -1065Q1504 -1026 1527 -974Q1550 -922 1550 -863V-731Q1548 -789 1524 -839Q1501 -889 1462 -926Q1422 -963 1370 -984Q1319 -1006 1262 -1006Q1205 -1006 1154 -984Q1102 -963 1063 -926Q1024 -889 1000 -839Q977 -789 975 -731V-863Q975 -922 998 -974Q1020 -1027 1059 -1066Q1098 -1105 1150 -1128Q1203 -1150 1262 -1150ZM1406 -1581Q1436 -1581 1462 -1570Q1488 -1559 1508 -1540Q1527 -1520 1538 -1494Q1550 -1468 1550 -1438Q1550 -1408 1538 -1382Q1527 -1356 1508 -1336Q1488 -1317 1462 -1306Q1436 -1294 1406 -1294H1262V-1438Q1262 -1468 1274 -1494Q1285 -1520 1304 -1540Q1324 -1559 1350 -1570Q1376 -1581 1406 -1581ZM1047 144Q1077 144 1103 155Q1129 166 1148 186Q1168 205 1179 231Q1190 257 1190 287H759Q759 257 770 231Q782 205 802 186Q821 166 847 155Q873 144 903 144L975 215ZM1622 144Q1652 144 1678 155Q1704 166 1724 186Q1743 205 1754 231Q1765 257 1765 287H1334Q1334 257 1346 231Q1357 205 1376 186Q1396 166 1422 155Q1448 144 1478 144L1550 215Z\"/></path>' },\n  { id:'chick', name:'小鸡', vb:'210 -1808 2394.1 2394.1', svg:\n    '<path fill=\"#000000\" d=\"M2188 -1510 1973 -935H2556Q2556 -911 2557 -887Q2558 -863 2558 -839Q2558 -791 2549 -745Q2540 -699 2510 -659L2126 -147Q2082 -88 2027 -40Q1972 9 1909 46V72Q1954 72 1993 89Q2032 106 2062 135Q2091 164 2108 203Q2125 242 2125 287V431H903V287Q903 243 920 204Q937 165 966 136Q996 106 1035 89Q1074 72 1118 72V-1Q1061 -46 1012 -100Q963 -153 928 -216L603 -791H256V-935Q256 -969 265 -1003Q274 -1037 291 -1067Q308 -1097 331 -1123Q354 -1149 383 -1168L478 -1231Q493 -1322 538 -1399Q583 -1476 650 -1532Q716 -1589 800 -1621Q883 -1653 975 -1653Q1045 -1653 1112 -1634Q1179 -1614 1238 -1578Q1296 -1543 1344 -1492Q1391 -1441 1423 -1378Q1514 -1442 1620 -1476Q1725 -1510 1837 -1510Z\"/><path fill=\"#FFB900\" d=\"M1981 -1366 1765 -791H2412Q2412 -768 2396 -747L2011 -233Q1965 -172 1902 -123L768 -791L687 -935Q653 -982 634 -1036Q615 -1091 615 -1150Q615 -1225 644 -1290Q672 -1356 720 -1404Q769 -1453 834 -1482Q900 -1510 975 -1510Q1049 -1510 1114 -1482Q1180 -1453 1228 -1404Q1277 -1355 1306 -1290Q1334 -1224 1334 -1150V-1069Q1372 -1138 1426 -1193Q1480 -1248 1545 -1286Q1610 -1325 1684 -1346Q1759 -1366 1837 -1366Z\"/><path fill=\"#FFD679\" d=\"M1190 -791Q1265 -791 1338 -770Q1412 -750 1477 -712Q1542 -675 1596 -622Q1651 -569 1688 -503L1902 -123Q1827 -63 1737 -32Q1647 0 1550 0Q1476 0 1406 -18Q1395 -7 1382 0Q1368 7 1352 7Q1335 7 1321 -1Q1307 -9 1296 -21Q1285 -33 1276 -48Q1268 -63 1262 -77Q1198 -115 1144 -168Q1089 -222 1052 -288L768 -791Z\"/><path fill=\"#F7630C\" d=\"M1765 215H1909Q1938 215 1960 236Q1981 258 1981 287H1047Q1047 258 1068 236Q1089 215 1118 215H1262V-77Q1330 -39 1406 -18V215H1622V-144Q1622 -173 1643 -194Q1664 -216 1693 -216Q1723 -216 1744 -195Q1765 -174 1765 -144ZM615 -1150Q647 -1150 667 -1130Q687 -1110 687 -1078V-935H400Q400 -968 417 -999Q434 -1030 462 -1048Z\"/><path fill=\"#000000\" d=\"M975 -1294Q1004 -1294 1026 -1272Q1047 -1251 1047 -1222V-1150Q1047 -1121 1026 -1100Q1004 -1078 975 -1078Q945 -1078 924 -1099Q903 -1120 903 -1150V-1222Q903 -1252 924 -1273Q945 -1294 975 -1294Z\"/></path>' },\n  { id:'owl', name:'猫头鹰', vb:'210 -1951 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2340 -216Q2385 -216 2424 -199Q2463 -182 2492 -152Q2522 -123 2539 -84Q2556 -45 2556 0Q2556 45 2539 84Q2522 123 2492 152Q2463 181 2424 198Q2385 215 2340 215H1711Q1676 240 1635 266Q1594 291 1550 312Q1505 333 1460 346Q1414 359 1370 359Q1326 359 1280 346Q1235 333 1190 312Q1146 291 1105 266Q1064 240 1029 215H472Q427 215 388 198Q349 181 320 152Q290 123 273 84Q256 45 256 0Q256 -45 273 -84Q290 -123 320 -152Q349 -182 388 -199Q427 -216 472 -216H642Q597 -300 570 -390Q543 -479 543 -575Q543 -699 577 -815Q611 -931 683 -1032Q651 -1125 651 -1222Q651 -1275 660 -1326Q670 -1378 688 -1428Q637 -1470 608 -1528Q579 -1587 579 -1653V-1707Q579 -1740 592 -1770Q605 -1799 627 -1821Q649 -1843 678 -1856Q708 -1869 741 -1869Q782 -1869 818 -1850Q853 -1830 876 -1797H1041Q1119 -1832 1202 -1850Q1285 -1869 1370 -1869Q1455 -1869 1538 -1850Q1621 -1832 1699 -1797H1865Q1888 -1830 1923 -1850Q1958 -1869 1999 -1869Q2032 -1869 2062 -1856Q2091 -1843 2113 -1821Q2135 -1799 2148 -1770Q2161 -1740 2161 -1707Q2161 -1663 2158 -1625Q2154 -1587 2143 -1553Q2132 -1519 2110 -1488Q2088 -1457 2052 -1428Q2070 -1378 2080 -1326Q2089 -1275 2089 -1222Q2089 -1125 2057 -1032Q2129 -931 2163 -815Q2197 -699 2197 -575Q2197 -479 2170 -390Q2143 -300 2098 -216Z\"/><path fill=\"#CA5010\" d=\"M1891 -1009Q1974 -919 2014 -808Q2053 -696 2053 -575Q2053 -504 2033 -434Q2013 -364 1978 -296Q1943 -229 1896 -166Q1850 -104 1796 -48Q1742 8 1684 55Q1627 102 1570 137Q1550 149 1525 163Q1500 177 1474 188Q1447 200 1420 208Q1394 215 1370 215Q1346 215 1320 208Q1293 200 1266 188Q1240 177 1215 163Q1190 149 1170 137Q1113 102 1056 55Q998 8 944 -48Q890 -104 844 -166Q797 -229 762 -296Q727 -364 707 -434Q687 -504 687 -575Q687 -696 726 -808Q766 -919 849 -1009Q823 -1058 809 -1112Q795 -1166 795 -1222Q795 -1298 818 -1366Q841 -1433 881 -1488Q921 -1544 976 -1588Q1031 -1632 1095 -1662Q1159 -1693 1229 -1709Q1299 -1725 1370 -1725Q1441 -1725 1511 -1709Q1581 -1693 1645 -1662Q1709 -1632 1764 -1588Q1819 -1544 1859 -1488Q1899 -1433 1922 -1366Q1945 -1298 1945 -1222Q1945 -1166 1931 -1112Q1917 -1058 1891 -1009Z\"/><path fill=\"#F7894A\" d=\"M1837 -575Q1837 -498 1819 -416Q1801 -335 1766 -258Q1732 -180 1683 -113Q1634 -46 1571 0H1169Q1106 -46 1057 -113Q1008 -180 974 -258Q939 -335 921 -416Q903 -498 903 -575Q903 -649 920 -721Q938 -793 976 -856Q1059 -787 1161 -753Q1263 -719 1370 -719Q1477 -719 1579 -753Q1681 -787 1764 -856Q1802 -793 1820 -721Q1837 -649 1837 -575Z\"/><path fill=\"#613D30\" d=\"M2340 72H472Q443 72 422 50Q400 29 400 0Q400 -30 421 -51Q442 -72 472 -72H2340Q2370 -72 2391 -51Q2412 -30 2412 0Q2412 29 2390 50Q2369 72 2340 72Z\"/><path fill=\"#FFB900\" d=\"M1693 -144Q1723 -144 1744 -123Q1765 -102 1765 -72V0Q1765 29 1744 50Q1722 72 1693 72V6Q1691 33 1670 52Q1650 72 1622 72V6Q1620 33 1599 52Q1578 72 1550 72V-72Q1550 -102 1571 -123Q1592 -144 1622 -144ZM1190 -144Q1220 -144 1241 -123Q1262 -102 1262 -72V72Q1234 72 1213 52Q1192 33 1190 6V72Q1162 72 1141 52Q1120 33 1118 6V72Q1089 72 1068 50Q1047 29 1047 0V-72Q1047 -101 1068 -122Q1089 -144 1118 -144ZM1478 -1042 1370 -827 1262 -1042 1370 -1150Z\"/><path fill=\"#EBA300\" d=\"M1999 -1725Q2007 -1725 2012 -1720Q2017 -1715 2017 -1707V-1653Q2017 -1623 2006 -1597Q1994 -1571 1974 -1552Q1955 -1532 1929 -1521Q1903 -1510 1873 -1510H1637Q1593 -1510 1552 -1497Q1511 -1484 1476 -1460Q1441 -1437 1414 -1404Q1386 -1370 1370 -1330Q1353 -1370 1326 -1404Q1299 -1437 1264 -1460Q1229 -1484 1188 -1497Q1147 -1510 1103 -1510H867Q837 -1510 811 -1521Q785 -1532 766 -1552Q746 -1571 734 -1597Q723 -1623 723 -1653V-1707Q723 -1715 728 -1720Q733 -1725 741 -1725Q753 -1725 756 -1714Q759 -1702 764 -1688Q768 -1675 778 -1664Q788 -1653 813 -1653H1083Q1142 -1653 1194 -1630Q1247 -1608 1286 -1569Q1325 -1530 1348 -1478Q1370 -1425 1370 -1366Q1370 -1426 1392 -1478Q1415 -1530 1454 -1569Q1493 -1608 1546 -1630Q1598 -1653 1658 -1653H1927Q1952 -1653 1962 -1664Q1972 -1675 1976 -1688Q1981 -1702 1984 -1714Q1987 -1725 1999 -1725Z\"/><path fill=\"#F7D7C4\" d=\"M1298 -1222Q1298 -1177 1281 -1138Q1264 -1099 1235 -1070Q1206 -1040 1167 -1023Q1128 -1006 1083 -1006Q1038 -1006 999 -1023Q960 -1040 930 -1070Q901 -1099 884 -1138Q867 -1177 867 -1222Q867 -1267 884 -1306Q901 -1345 930 -1374Q960 -1404 999 -1421Q1038 -1438 1083 -1438Q1128 -1438 1167 -1421Q1206 -1404 1235 -1374Q1264 -1345 1281 -1306Q1298 -1267 1298 -1222ZM1873 -1222Q1873 -1177 1856 -1138Q1839 -1099 1810 -1070Q1781 -1040 1742 -1023Q1703 -1006 1658 -1006Q1613 -1006 1574 -1023Q1535 -1040 1506 -1070Q1476 -1099 1459 -1138Q1442 -1177 1442 -1222Q1442 -1267 1459 -1306Q1476 -1345 1506 -1374Q1535 -1404 1574 -1421Q1613 -1438 1658 -1438Q1703 -1438 1742 -1421Q1781 -1404 1810 -1374Q1839 -1345 1856 -1306Q1873 -1267 1873 -1222Z\"/><path fill=\"#000000\" d=\"M1208 -1222Q1208 -1196 1198 -1173Q1188 -1150 1171 -1133Q1154 -1116 1132 -1106Q1109 -1096 1083 -1096Q1057 -1096 1034 -1106Q1011 -1116 994 -1133Q977 -1150 967 -1173Q957 -1196 957 -1222Q957 -1248 967 -1271Q977 -1294 994 -1311Q1011 -1328 1034 -1338Q1057 -1348 1083 -1348Q1109 -1348 1132 -1338Q1155 -1328 1172 -1311Q1189 -1294 1198 -1271Q1208 -1248 1208 -1222ZM1783 -1222Q1783 -1196 1773 -1173Q1763 -1150 1746 -1133Q1729 -1116 1706 -1106Q1684 -1096 1658 -1096Q1632 -1096 1609 -1106Q1586 -1116 1569 -1133Q1552 -1150 1542 -1173Q1532 -1196 1532 -1222Q1532 -1248 1542 -1271Q1552 -1294 1569 -1311Q1586 -1328 1609 -1338Q1632 -1348 1658 -1348Q1684 -1348 1707 -1338Q1730 -1328 1747 -1311Q1764 -1294 1774 -1271Q1783 -1248 1783 -1222Z\"/></path>' },\n  { id:'cow', name:'奶牛', vb:'210 -1627.5 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M1177 -1150H1981Q2101 -1150 2206 -1105Q2310 -1060 2388 -982Q2466 -904 2511 -800Q2556 -695 2556 -575V215H2412V431H1553L1682 108Q1624 80 1579 34Q1534 -12 1508 -72H1478V59L1406 131V431H975V-110Q931 -134 902 -169Q873 -204 853 -249L738 -503H543Q484 -503 432 -526Q380 -549 341 -588Q302 -628 279 -680Q256 -732 256 -791V-850L586 -1180Q643 -1237 714 -1266Q785 -1294 866 -1294Q918 -1294 960 -1284Q1001 -1275 1038 -1257Q1074 -1239 1108 -1212Q1141 -1185 1177 -1150Z\"/><path fill=\"#CCCCCC\" d=\"M1909 -72V-360L2125 -216L1909 287H1765Z\"/><path fill=\"#FFFFFF\" d=\"M1837 -1006 2406 -647Q2412 -611 2412 -575V-216L2340 -146V-503L2268 -318V287H2125V0L1622 -216H1334V0L1262 72V287H1118V-216Q1071 -216 1038 -239Q1005 -262 986 -304L831 -647H687L492 -734L472 -863L687 -1078Q724 -1115 770 -1132Q815 -1150 866 -1150Q917 -1150 963 -1132Q1009 -1115 1045 -1078L1121 -874Q1224 -897 1324 -926Q1423 -954 1524 -981Q1530 -982 1544 -986Q1559 -991 1575 -995Q1591 -999 1604 -1002Q1618 -1006 1622 -1006Z\"/><path fill=\"#383838\" d=\"M1118 -1006H1622V-647Q1622 -617 1610 -591Q1599 -565 1580 -546Q1560 -526 1534 -514Q1508 -503 1478 -503H1334Q1290 -503 1262 -522Q1235 -542 1210 -575L916 -968Q903 -986 903 -1006Q903 -1030 912 -1044Q921 -1058 936 -1066Q950 -1073 968 -1076Q987 -1078 1007 -1078H1045ZM1981 -1006Q2060 -1006 2132 -979Q2203 -952 2259 -904Q2315 -856 2354 -790Q2392 -725 2406 -647H2197Q2123 -647 2058 -675Q1992 -703 1943 -752Q1894 -801 1866 -866Q1837 -932 1837 -1006Z\"/><path fill=\"#757575\" d=\"M2268 -144Q2268 -173 2290 -194Q2311 -216 2340 -216H2412V72Q2382 72 2356 60Q2330 49 2310 30Q2291 10 2280 -16Q2268 -42 2268 -72Z\"/><path fill=\"#000000\" d=\"M723 -1006Q737 -1006 748 -996Q759 -985 759 -971V-899Q759 -884 748 -874Q738 -863 723 -863Q708 -863 698 -874Q687 -884 687 -899V-971Q687 -985 698 -996Q709 -1006 723 -1006Z\"/><path fill=\"#EE9889\" d=\"M2125 -72V0H1837Q1792 0 1753 -17Q1714 -34 1685 -64Q1656 -93 1639 -132Q1622 -171 1622 -216Q1697 -216 1768 -236Q1840 -255 1905 -292ZM1047 -791Q1021 -791 994 -801Q967 -811 948 -830L843 -935H1190Q1190 -905 1179 -879Q1168 -853 1148 -834Q1129 -814 1103 -802Q1077 -791 1047 -791ZM400 -791 472 -863 687 -647H543Q513 -647 487 -658Q461 -670 442 -690Q422 -709 411 -735Q400 -761 400 -791Z\"/></path>' },\n  { id:'sheep', name:'绵羊', vb:'210 -1736 2393 2393', svg:\n    '<path fill=\"#000000\" d=\"M1778 -1150H2089Q2185 -1150 2270 -1113Q2355 -1076 2418 -1012Q2482 -949 2519 -864Q2556 -779 2556 -683Q2556 -657 2556 -630Q2557 -604 2557 -578Q2557 -517 2552 -464Q2547 -411 2532 -362Q2517 -314 2488 -270Q2460 -226 2412 -183V431H1981V-13L1921 -72H1764Q1710 3 1633 38Q1556 72 1465 72L1406 131V431H975V65Q912 52 860 20Q807 -13 768 -60Q730 -108 708 -166Q687 -224 687 -288V-327Q618 -388 580 -472Q543 -555 543 -647Q484 -647 432 -670Q380 -693 341 -732Q302 -772 279 -824Q256 -876 256 -935V-994L514 -1252Q522 -1260 529 -1266Q536 -1273 544 -1279Q544 -1327 559 -1369Q574 -1411 602 -1442Q629 -1474 669 -1492Q709 -1510 759 -1510H975Q1053 -1510 1119 -1472Q1185 -1433 1224 -1366H1406Q1464 -1366 1518 -1351Q1573 -1336 1621 -1308Q1669 -1280 1709 -1240Q1749 -1200 1778 -1150Z\"/><path fill=\"#FFFFFF\" d=\"M1683 -1006H2089Q2156 -1006 2214 -980Q2273 -955 2317 -911Q2361 -867 2386 -808Q2412 -750 2412 -683V-503Q2412 -425 2374 -359Q2335 -293 2268 -254L2209 -160Q2193 -164 2160 -173Q2126 -182 2090 -192Q2054 -201 2023 -208Q1992 -216 1981 -216H1680Q1668 -184 1648 -158Q1628 -131 1602 -112Q1575 -93 1544 -82Q1512 -72 1478 -72H1334L1217 -22L1118 -72H1047Q1002 -72 963 -89Q924 -106 894 -136Q865 -165 848 -204Q831 -243 831 -288V-399Q764 -437 726 -504Q687 -570 687 -647V-863Q687 -893 696 -924Q704 -956 710 -985Q722 -1050 734 -1108Q745 -1165 759 -1222Q729 -1222 708 -1243Q687 -1264 687 -1294Q687 -1324 708 -1345Q729 -1366 759 -1366H975Q1005 -1366 1031 -1354Q1057 -1343 1076 -1324Q1096 -1304 1107 -1278Q1118 -1252 1118 -1222H1406Q1455 -1222 1500 -1206Q1544 -1190 1581 -1162Q1618 -1133 1644 -1093Q1671 -1053 1683 -1006Z\"/><path fill=\"#757575\" d=\"M831 -1222Q876 -1222 915 -1205Q954 -1188 984 -1158Q1013 -1129 1030 -1090Q1047 -1051 1047 -1006Q1047 -961 1030 -922Q1013 -883 984 -854Q954 -825 915 -808Q876 -791 831 -791H543Q505 -791 472 -810Q439 -830 420 -863L444 -905L400 -935L615 -1150Q628 -1163 645 -1176Q662 -1189 680 -1199Q699 -1209 719 -1216Q739 -1222 759 -1222ZM1981 -216Q2007 -216 2032 -216Q2056 -215 2082 -215Q2130 -215 2178 -222Q2226 -229 2268 -254V287H2125V-72ZM1118 -72H1334V0L1262 72V287H1118Z\"/><path fill=\"#000000\" d=\"M795 -1150Q810 -1150 820 -1140Q831 -1129 831 -1114V-1042Q831 -1027 820 -1016Q810 -1006 795 -1006Q780 -1006 770 -1016Q759 -1027 759 -1042V-1114Q759 -1129 770 -1140Q780 -1150 795 -1150Z\"/><path fill=\"#383838\" d=\"M903 -935V-1078L1148 -833Q1128 -813 1102 -802Q1075 -791 1046 -791Q1016 -791 990 -802Q964 -814 944 -834Q925 -853 914 -879Q903 -905 903 -935ZM420 -863Q411 -880 406 -898Q400 -916 400 -935H543Q543 -906 522 -884Q501 -863 472 -863Z\"/></path>' },\n  { id:'mouse', name:'老鼠', vb:'210 -1771 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M1577 -1366H1909Q1998 -1366 2081 -1343Q2164 -1320 2236 -1278Q2307 -1235 2366 -1176Q2425 -1117 2468 -1046Q2510 -974 2533 -891Q2556 -808 2556 -719V-360Q2556 -251 2528 -150Q2499 -49 2448 39Q2396 127 2324 199Q2252 271 2164 322Q2076 374 1975 402Q1874 431 1765 431H831Q786 431 747 414Q708 397 678 368Q649 338 632 299Q615 260 615 215Q615 170 632 131Q649 92 678 63Q708 34 748 17Q787 0 831 0V-72Q831 -128 852 -178Q872 -228 908 -266Q943 -305 991 -330Q1039 -354 1095 -359L1161 -513L1141 -522Q1092 -477 1030 -454Q969 -431 903 -431H543Q484 -431 432 -454Q380 -477 341 -516Q302 -556 279 -608Q256 -660 256 -719V-796L831 -1179Q831 -1262 861 -1336Q891 -1409 944 -1464Q998 -1518 1070 -1550Q1142 -1581 1226 -1581Q1281 -1581 1334 -1566Q1386 -1550 1432 -1522Q1477 -1494 1514 -1454Q1551 -1415 1577 -1366Z\"/><path fill=\"#FFFFFF\" d=\"M1909 -1222Q2013 -1222 2104 -1182Q2196 -1143 2264 -1074Q2333 -1006 2372 -914Q2412 -823 2412 -719V-503Q2412 -440 2401 -378Q2390 -316 2380 -253L2255 -247Q2225 -231 2192 -224Q2159 -216 2125 -216L1998 -146L1909 -216Q1864 -216 1825 -233Q1786 -250 1756 -279Q1727 -308 1710 -347Q1693 -386 1693 -431V-503H1550L1478 -360L1358 -289L1252 -360Q1259 -378 1268 -396Q1277 -415 1286 -434Q1294 -454 1300 -474Q1305 -493 1305 -513Q1305 -558 1284 -587Q1264 -616 1234 -636Q1203 -656 1166 -670Q1129 -683 1096 -698Q1070 -641 1018 -608Q965 -575 903 -575H543L483 -693L543 -815L1047 -1150V-1222Z\"/><path fill=\"#EE9889\" d=\"M2256 -247Q2290 -265 2318 -292Q2347 -318 2368 -350Q2388 -382 2400 -419Q2411 -456 2412 -495V-360Q2412 -271 2389 -188Q2366 -105 2324 -34Q2281 38 2222 97Q2163 156 2092 198Q2020 241 1937 264Q1854 287 1765 287H831Q801 287 780 266Q759 245 759 215Q759 185 780 164Q802 144 831 144H1765Q1853 144 1933 115Q2013 86 2078 34Q2144 -18 2190 -90Q2236 -161 2256 -247ZM1226 -1438Q1278 -1438 1324 -1418Q1370 -1398 1404 -1364Q1438 -1330 1458 -1284Q1478 -1238 1478 -1186Q1478 -1134 1458 -1088Q1438 -1042 1404 -1008Q1370 -974 1324 -954Q1278 -935 1226 -935H975V-1186Q975 -1238 994 -1284Q1014 -1330 1048 -1364Q1082 -1398 1128 -1418Q1174 -1438 1226 -1438ZM1190 -216 1252 -360H1478L1334 -72H975Q975 -102 986 -128Q997 -154 1016 -174Q1036 -193 1062 -204Q1088 -216 1118 -216ZM1478 -72Q1478 -102 1490 -128Q1501 -154 1520 -174Q1540 -193 1566 -204Q1592 -216 1622 -216H2125Q2125 -186 2114 -160Q2102 -134 2082 -114Q2063 -95 2037 -84Q2011 -72 1981 -72ZM543 -575Q513 -575 487 -586Q461 -598 442 -618Q422 -637 411 -663Q400 -689 400 -719L543 -815Z\"/><path fill=\"#F03A17\" d=\"M831 -935Q860 -935 882 -914Q903 -892 903 -863V-791Q903 -761 882 -740Q861 -719 831 -719Q801 -719 780 -740Q759 -761 759 -791V-863Q759 -892 780 -914Q802 -935 831 -935Z\"/></path>' },\n  { id:'whale', name:'鲸鱼', vb:'209.5 -1915 2393 2393', svg:\n    '<path fill=\"#000000\" d=\"M2022 -1643Q2137 -1622 2235 -1564Q2333 -1506 2404 -1421Q2475 -1336 2515 -1230Q2555 -1123 2555 -1006Q2555 -907 2556 -810Q2556 -713 2556 -614Q2556 -492 2528 -376Q2500 -259 2446 -155Q2391 -51 2310 37Q2229 125 2124 189V431Q2100 431 2076 432Q2053 432 2029 432Q1984 432 1940 429Q1897 426 1856 416Q1816 406 1778 388Q1739 369 1703 338Q1634 349 1564 354Q1495 359 1425 359H615Q553 359 500 337Q448 315 410 277Q371 239 349 186Q327 134 327 72V-67Q293 -115 274 -172Q256 -228 256 -287V-575Q256 -693 312 -780Q369 -867 481 -909Q443 -940 421 -984Q399 -1028 399 -1078Q399 -1152 428 -1218Q456 -1283 505 -1332Q554 -1381 620 -1410Q685 -1438 759 -1438Q832 -1438 902 -1407Q972 -1438 1046 -1438Q1120 -1438 1186 -1410Q1251 -1381 1300 -1332Q1348 -1283 1376 -1218Q1405 -1152 1405 -1078Q1405 -1038 1391 -1001Q1377 -964 1350 -935H1477V-1869H1621Q1684 -1869 1744 -1856Q1805 -1844 1858 -1816Q1910 -1789 1952 -1746Q1995 -1703 2022 -1643Z\"/><path fill=\"#00BCF2\" d=\"M1908 -1510Q2012 -1510 2104 -1470Q2195 -1430 2264 -1362Q2332 -1293 2372 -1201Q2411 -1109 2411 -1006Q2411 -907 2412 -809Q2412 -711 2412 -612Q2412 -568 2409 -520Q2406 -471 2392 -429Q2390 -422 2382 -406Q2373 -390 2364 -372Q2354 -355 2344 -339Q2335 -323 2330 -317Q2267 -233 2196 -157Q2125 -81 2054 -5Q2031 20 2013 47Q1995 74 1980 104V287Q1911 287 1852 264Q1794 240 1752 183Q1731 179 1710 170Q1690 161 1672 152Q1654 142 1638 134Q1623 127 1611 124Q1602 122 1592 122Q1583 122 1574 122Q1547 122 1520 122Q1493 123 1466 123L1334 215H615Q583 215 557 204Q531 194 512 175Q492 156 482 130Q471 104 471 72H831Q862 72 888 62Q915 51 934 32Q954 12 964 -14Q975 -40 975 -72H616Q569 -72 529 -88Q489 -104 460 -132Q432 -161 416 -201Q400 -241 400 -288V-575Q400 -622 416 -662Q432 -702 460 -730Q489 -759 529 -775Q569 -791 616 -791H831Q840 -812 860 -830Q880 -847 904 -847Q928 -847 947 -830Q966 -812 974 -791H1908Q1953 -791 1992 -808Q2031 -825 2060 -854Q2090 -883 2107 -922Q2124 -961 2124 -1006Q2124 -1051 2107 -1090Q2090 -1129 2061 -1158Q2032 -1188 1993 -1205Q1954 -1222 1909 -1222Q1909 -1202 1904 -1185Q1900 -1168 1892 -1151Q1873 -1109 1844 -1081Q1816 -1053 1781 -1036Q1746 -1020 1705 -1013Q1664 -1006 1621 -1006V-1294L1693 -1366L1621 -1438V-1725Q1662 -1725 1703 -1718Q1744 -1711 1780 -1694Q1817 -1677 1846 -1650Q1875 -1622 1892 -1581Q1899 -1564 1904 -1546Q1908 -1528 1908 -1510Z\"/><path fill=\"#69EAFF\" d=\"M974 -791H830V-1078Q830 -1107 809 -1128Q788 -1150 759 -1150Q729 -1150 708 -1129Q687 -1108 687 -1078Q687 -1049 666 -1028Q644 -1006 615 -1006Q586 -1006 564 -1028Q543 -1049 543 -1078Q543 -1123 560 -1162Q577 -1201 606 -1230Q636 -1260 675 -1277Q714 -1294 759 -1294Q799 -1294 836 -1279Q873 -1264 902 -1238Q932 -1264 969 -1279Q1006 -1294 1046 -1294Q1091 -1294 1130 -1277Q1169 -1260 1198 -1230Q1228 -1201 1245 -1162Q1262 -1123 1262 -1078Q1262 -1049 1240 -1028Q1219 -1006 1190 -1006Q1161 -1006 1140 -1028Q1118 -1049 1118 -1078Q1118 -1108 1097 -1129Q1076 -1150 1046 -1150Q1016 -1150 995 -1129Q974 -1108 974 -1078ZM1693 -216V0Q1693 49 1709 96Q1725 143 1753 183Q1672 201 1590 208Q1508 215 1425 215H1334Q1334 148 1347 86Q1360 24 1388 -29Q1417 -82 1463 -124Q1509 -165 1575 -191Q1604 -202 1633 -209Q1662 -216 1693 -216ZM1888 -216H1980Q2041 -216 2100 -230Q2159 -245 2212 -273Q2265 -301 2311 -341Q2357 -381 2392 -431Q2354 -251 2250 -114Q2147 24 1980 105V42Q1980 6 1978 -29Q1975 -64 1966 -96Q1956 -129 1938 -159Q1919 -189 1888 -216Z\"/><path fill=\"#000000\" d=\"M1189 -216Q1219 -216 1240 -195Q1261 -174 1261 -144V-72Q1261 -42 1240 -21Q1219 0 1189 0Q1159 0 1138 -21Q1117 -42 1117 -72V-144Q1117 -174 1138 -195Q1159 -216 1189 -216Z\"/></path>' },\n  { id:'octopus', name:'章鱼', vb:'209.5 -1915 2393 2393', svg:\n    '<path fill=\"#000000\" d=\"M1693 431Q1608 431 1532 392Q1457 354 1406 287Q1355 355 1279 393Q1203 431 1118 431H975Q921 431 874 406Q826 381 796 336Q768 357 736 368Q703 378 668 378Q605 378 555 346Q505 313 470 263Q436 213 418 152Q400 92 400 36Q400 -55 436 -130Q472 -204 538 -265Q430 -351 379 -467Q328 -583 328 -719Q328 -763 345 -802Q362 -842 391 -872Q420 -901 460 -918Q499 -935 543 -935Q578 -935 615 -922V-938Q576 -944 544 -964Q511 -983 487 -1011Q463 -1039 450 -1075Q436 -1111 436 -1150Q436 -1195 453 -1234Q470 -1273 499 -1302Q528 -1332 567 -1349Q606 -1366 651 -1366Q720 -1366 784 -1343Q849 -1320 903 -1275V-1366Q903 -1470 942 -1562Q982 -1653 1050 -1722Q1119 -1790 1210 -1830Q1302 -1869 1406 -1869Q1510 -1869 1602 -1830Q1693 -1790 1762 -1722Q1830 -1653 1870 -1562Q1909 -1470 1909 -1366V-1275Q1962 -1320 2027 -1343Q2092 -1366 2161 -1366Q2206 -1366 2245 -1349Q2284 -1332 2313 -1302Q2342 -1273 2359 -1234Q2376 -1195 2376 -1150Q2376 -1111 2362 -1076Q2349 -1040 2325 -1012Q2301 -983 2268 -964Q2236 -944 2197 -938V-904Q2234 -917 2268 -917Q2313 -917 2352 -900Q2391 -883 2420 -854Q2450 -824 2467 -785Q2484 -746 2484 -701Q2484 -637 2470 -576Q2455 -515 2428 -459Q2401 -403 2362 -354Q2323 -304 2273 -265Q2340 -207 2376 -130Q2412 -53 2412 36Q2412 92 2394 152Q2376 213 2342 263Q2307 313 2257 346Q2207 378 2144 378Q2109 378 2076 368Q2044 357 2016 336Q1994 368 1968 387Q1942 406 1914 416Q1885 426 1854 429Q1823 432 1790 432Q1766 432 1742 432Q1718 431 1693 431Z\"/><path fill=\"#F7630C\" d=\"M1916 -288Q1882 -288 1848 -289Q1815 -290 1782 -294Q1750 -299 1719 -310Q1688 -320 1658 -338Q1683 -296 1713 -272Q1743 -247 1776 -234Q1808 -222 1843 -219Q1878 -216 1914 -216H1970Q2000 -216 2029 -214Q2058 -212 2086 -204Q2115 -197 2142 -182Q2170 -167 2195 -142Q2230 -107 2249 -60Q2268 -14 2268 36Q2268 60 2260 94Q2251 129 2236 160Q2220 191 2197 213Q2174 235 2144 235Q2114 235 2093 214Q2072 193 2072 163Q2072 143 2080 130Q2089 118 2098 106Q2108 93 2116 78Q2125 62 2125 36Q2125 14 2116 -6Q2108 -25 2093 -40Q2078 -55 2058 -64Q2039 -72 2017 -72Q1994 -72 1972 -72Q1949 -71 1928 -71Q1886 -71 1847 -74Q1808 -76 1770 -86Q1733 -95 1696 -113Q1659 -131 1622 -162V72Q1622 101 1643 122Q1664 144 1693 144H1837Q1866 144 1888 165Q1909 186 1909 215Q1909 245 1888 266Q1867 287 1837 287H1693Q1648 287 1609 270Q1570 253 1541 224Q1512 195 1495 156Q1478 117 1478 72V-144Q1478 -174 1457 -195Q1436 -216 1406 -216Q1376 -216 1355 -195Q1334 -174 1334 -144V72Q1334 115 1318 154Q1301 194 1271 224Q1240 255 1201 271Q1162 287 1118 287H975Q945 287 924 266Q903 245 903 215Q903 186 924 165Q946 144 975 144H1118Q1147 144 1168 122Q1190 101 1190 72V-162Q1152 -131 1116 -113Q1079 -95 1042 -86Q1004 -76 965 -74Q926 -71 884 -71Q863 -71 840 -72Q818 -72 795 -72Q773 -72 754 -64Q734 -55 719 -40Q704 -25 696 -6Q687 14 687 36Q687 62 696 78Q704 93 714 106Q723 118 732 130Q740 143 740 163Q740 193 719 214Q698 235 668 235Q638 235 615 213Q592 191 576 160Q560 129 552 94Q543 60 543 36Q543 -13 559 -54Q575 -96 604 -128Q632 -160 671 -182Q710 -203 757 -213Q762 -214 767 -215Q772 -216 777 -216Q807 -216 836 -215Q864 -214 891 -214Q931 -214 967 -218Q1003 -222 1036 -235Q1069 -248 1098 -272Q1128 -297 1155 -338Q1107 -314 1059 -301Q1011 -288 957 -288H938Q909 -288 882 -288Q856 -289 830 -292Q805 -295 778 -302Q752 -308 724 -320Q667 -344 620 -384Q574 -423 541 -473Q508 -523 490 -581Q472 -639 472 -701Q472 -718 476 -734Q479 -751 487 -764Q495 -776 509 -784Q523 -791 543 -791Q573 -791 594 -770Q615 -749 615 -719V-701Q615 -645 636 -596Q657 -547 694 -510Q731 -473 780 -452Q829 -431 885 -431H930Q956 -431 981 -432Q1006 -434 1032 -442Q972 -458 922 -491Q871 -524 835 -570Q799 -615 779 -672Q759 -728 759 -791V-971Q759 -993 750 -1013Q742 -1033 727 -1047Q712 -1061 692 -1070Q673 -1078 651 -1078Q622 -1078 600 -1100Q579 -1121 579 -1150Q579 -1179 600 -1200Q622 -1222 651 -1222Q755 -1222 829 -1148Q865 -1112 884 -1067Q903 -1022 903 -971V-791Q903 -747 920 -708Q937 -668 966 -638Q995 -609 1034 -592Q1074 -575 1118 -575H1190V-647Q1160 -647 1134 -658Q1108 -670 1088 -690Q1069 -709 1058 -735Q1047 -761 1047 -791V-811Q1047 -839 1048 -866Q1050 -892 1058 -916Q1065 -939 1082 -959Q1099 -979 1129 -993Q1089 -1041 1068 -1100Q1047 -1159 1047 -1222V-1366Q1047 -1440 1075 -1506Q1103 -1571 1152 -1620Q1201 -1668 1266 -1696Q1332 -1725 1406 -1725Q1480 -1725 1546 -1696Q1611 -1668 1660 -1620Q1708 -1571 1736 -1506Q1765 -1440 1765 -1366Q1765 -1340 1766 -1316Q1766 -1291 1766 -1268Q1766 -1230 1764 -1195Q1761 -1160 1752 -1126Q1744 -1093 1728 -1060Q1711 -1027 1683 -993Q1720 -975 1742 -940Q1765 -905 1765 -863V-791Q1765 -761 1754 -735Q1743 -709 1724 -690Q1704 -670 1678 -658Q1652 -647 1622 -647V-575H1693Q1738 -575 1777 -592Q1816 -609 1846 -638Q1875 -668 1892 -707Q1909 -746 1909 -791V-971Q1909 -1022 1928 -1067Q1947 -1112 1983 -1148Q2057 -1222 2161 -1222Q2190 -1222 2212 -1200Q2233 -1179 2233 -1150Q2233 -1121 2212 -1100Q2190 -1078 2161 -1078Q2139 -1078 2120 -1070Q2100 -1061 2085 -1047Q2070 -1033 2062 -1013Q2053 -993 2053 -971V-791Q2053 -728 2033 -672Q2013 -615 1977 -570Q1941 -524 1890 -491Q1840 -458 1780 -442Q1818 -431 1855 -431H1927Q1983 -431 2032 -452Q2081 -473 2118 -510Q2155 -547 2176 -596Q2197 -645 2197 -701Q2197 -730 2218 -752Q2239 -773 2268 -773Q2298 -773 2319 -752Q2340 -731 2340 -701Q2340 -615 2308 -540Q2275 -465 2219 -409Q2163 -353 2088 -320Q2013 -288 1927 -288Z\"/><path fill=\"#F7B189\" d=\"M1226 -1510Q1241 -1510 1252 -1500Q1262 -1489 1262 -1474Q1262 -1459 1252 -1448Q1241 -1438 1226 -1438Q1211 -1438 1200 -1448Q1190 -1459 1190 -1474Q1190 -1489 1200 -1500Q1211 -1510 1226 -1510ZM1478 -1581Q1507 -1581 1528 -1560Q1550 -1539 1550 -1510Q1550 -1480 1529 -1459Q1508 -1438 1478 -1438Q1448 -1438 1427 -1459Q1406 -1480 1406 -1510Q1406 -1539 1428 -1560Q1449 -1581 1478 -1581ZM1298 -1294Q1313 -1294 1324 -1284Q1334 -1273 1334 -1258Q1334 -1243 1324 -1232Q1313 -1222 1298 -1222Q1283 -1222 1272 -1232Q1262 -1243 1262 -1258Q1262 -1273 1272 -1284Q1283 -1294 1298 -1294ZM1586 -1366Q1600 -1366 1611 -1355Q1622 -1344 1622 -1330Q1622 -1316 1611 -1305Q1600 -1294 1586 -1294Q1571 -1294 1560 -1304Q1550 -1315 1550 -1330Q1550 -1345 1560 -1356Q1571 -1366 1586 -1366Z\"/><path fill=\"#000000\" d=\"M1190 -935Q1219 -935 1240 -914Q1262 -892 1262 -863V-791Q1262 -761 1241 -740Q1220 -719 1190 -719Q1161 -719 1140 -740Q1118 -762 1118 -791V-863Q1118 -892 1140 -914Q1161 -935 1190 -935ZM1622 -935Q1651 -935 1672 -914Q1693 -892 1693 -863V-791Q1693 -762 1672 -740Q1651 -719 1622 -719Q1592 -719 1571 -740Q1550 -761 1550 -791V-863Q1550 -892 1572 -914Q1593 -935 1622 -935Z\"/></path>' },\n  { id:'turtle', name:'乌龟', vb:'210 -1663.5 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2125 431Q2080 431 2041 414Q2002 397 1972 368Q1943 338 1926 299Q1909 260 1909 215V144H1334V215Q1334 260 1317 299Q1300 338 1270 368Q1241 397 1202 414Q1163 431 1118 431H1047Q1007 431 970 416Q932 402 903 376Q879 397 855 408Q831 419 807 424Q783 429 757 430Q731 431 702 431H687Q642 431 603 414Q564 397 535 368Q506 338 489 299Q472 260 472 215V36Q472 -1 479 -40Q486 -79 500 -116Q514 -153 534 -187Q554 -221 580 -248Q561 -282 552 -320Q543 -358 543 -396V-719H256V-1006Q256 -1080 284 -1146Q313 -1211 362 -1260Q410 -1309 476 -1338Q541 -1366 615 -1366H687Q746 -1366 802 -1350Q857 -1335 906 -1306Q954 -1277 994 -1236Q1035 -1195 1064 -1144Q1145 -1182 1231 -1202Q1317 -1222 1406 -1222H1693Q1802 -1222 1903 -1194Q2004 -1165 2092 -1114Q2179 -1062 2252 -990Q2324 -918 2376 -830Q2427 -742 2456 -642Q2484 -541 2484 -432V-376Q2519 -346 2538 -304Q2556 -262 2556 -216Q2556 -181 2545 -149Q2534 -117 2514 -90Q2495 -63 2468 -42Q2441 -22 2408 -11Q2412 8 2412 33V215Q2412 259 2395 298Q2378 337 2348 366Q2319 396 2280 414Q2241 431 2197 431Z\"/><path fill=\"#D48C00\" d=\"M1118 0V-431L1334 -216H2125V0Z\"/><path fill=\"#107C10\" d=\"M2340 -432V-216H1334L759 -432Q759 -566 810 -684Q861 -801 948 -889Q1036 -977 1154 -1028Q1272 -1078 1406 -1078H1693Q1827 -1078 1945 -1028Q2063 -977 2150 -889Q2238 -801 2289 -684Q2340 -566 2340 -432Z\"/><path fill=\"#BAD80A\" d=\"M1028 -579 1390 -200 1190 0V215Q1190 240 1180 254Q1170 269 1154 276Q1139 283 1119 285Q1099 287 1080 287Q1060 287 1042 285Q1023 283 1008 276Q993 268 984 254Q975 239 975 215V-144L831 0V215Q831 240 821 254Q811 269 796 276Q780 283 760 285Q740 287 721 287Q701 287 682 285Q663 283 648 276Q633 268 624 254Q615 239 615 215V36Q615 -8 627 -44Q639 -79 659 -110Q679 -141 705 -169Q731 -197 760 -226L776 -241Q734 -266 710 -307Q687 -348 687 -396V-719Q687 -749 676 -775Q664 -801 644 -820Q625 -840 599 -852Q573 -863 543 -863H400V-1006Q400 -1051 417 -1090Q434 -1129 463 -1158Q492 -1188 531 -1205Q570 -1222 615 -1222H687Q745 -1222 798 -1199Q850 -1176 890 -1137Q929 -1098 952 -1046Q975 -993 975 -935V-686Q975 -684 982 -670Q990 -655 1000 -637Q1009 -619 1018 -602Q1026 -585 1028 -579ZM2129 -220Q2158 -191 2184 -164Q2209 -137 2228 -107Q2246 -77 2257 -42Q2268 -7 2268 36V215Q2268 244 2247 266Q2226 287 2197 287H2125Q2095 287 2074 266Q2053 245 2053 215V0L1832 -221Z\"/><path fill=\"#000000\" d=\"M759 -1150Q789 -1150 810 -1129Q831 -1108 831 -1078V-1006Q831 -977 810 -956Q788 -935 759 -935Q730 -935 708 -956Q687 -977 687 -1006V-1078Q687 -1108 708 -1129Q729 -1150 759 -1150Z\"/><path fill=\"#73AA24\" d=\"M1550 -575Q1579 -575 1600 -554Q1622 -532 1622 -503V-213H1478V-503Q1478 -533 1499 -554Q1520 -575 1550 -575ZM1262 -575Q1292 -575 1313 -554Q1334 -533 1334 -503V-268L1190 -360V-503Q1190 -533 1211 -554Q1232 -575 1262 -575ZM1837 -575Q1867 -575 1888 -554Q1909 -533 1909 -503V-198H1765V-503Q1765 -533 1786 -554Q1807 -575 1837 -575ZM2125 -575Q2154 -575 2176 -554Q2197 -532 2197 -503V-198H2053V-503Q2053 -533 2074 -554Q2095 -575 2125 -575ZM1693 -791Q1723 -791 1744 -770Q1765 -749 1765 -719Q1765 -689 1744 -668Q1723 -647 1693 -647Q1664 -647 1643 -668Q1622 -690 1622 -719Q1622 -748 1643 -770Q1664 -791 1693 -791ZM1406 -791Q1436 -791 1457 -770Q1478 -749 1478 -719Q1478 -689 1457 -668Q1436 -647 1406 -647Q1376 -647 1355 -668Q1334 -689 1334 -719Q1334 -749 1355 -770Q1376 -791 1406 -791ZM1118 -791Q1148 -791 1169 -770Q1190 -749 1190 -719Q1190 -689 1169 -668Q1148 -647 1118 -647Q1089 -647 1068 -668Q1047 -690 1047 -719Q1047 -748 1068 -770Q1089 -791 1118 -791ZM1262 -863Q1232 -863 1211 -884Q1190 -905 1190 -935Q1190 -964 1212 -985Q1233 -1006 1262 -1006Q1291 -1006 1312 -985Q1334 -964 1334 -935Q1334 -905 1313 -884Q1292 -863 1262 -863ZM1550 -863Q1520 -863 1499 -884Q1478 -905 1478 -935Q1478 -964 1500 -985Q1521 -1006 1550 -1006Q1579 -1006 1600 -985Q1622 -964 1622 -935Q1622 -906 1600 -884Q1579 -863 1550 -863ZM1837 -863Q1807 -863 1786 -884Q1765 -905 1765 -935Q1765 -964 1786 -985Q1808 -1006 1837 -1006Q1866 -1006 1888 -985Q1909 -964 1909 -935Q1909 -905 1888 -884Q1867 -863 1837 -863ZM1981 -791Q2011 -791 2032 -770Q2053 -749 2053 -719Q2053 -689 2032 -668Q2011 -647 1981 -647Q1951 -647 1930 -668Q1909 -689 1909 -719Q1909 -749 1930 -770Q1951 -791 1981 -791ZM508 -1078Q522 -1078 532 -1067Q543 -1056 543 -1042Q543 -1028 532 -1017Q522 -1006 508 -1006Q494 -1006 483 -1017Q472 -1028 472 -1042Q472 -1057 482 -1068Q493 -1078 508 -1078Z\"/><path fill=\"#FFB900\" d=\"M975 -686Q1024 -663 1061 -626L1349 -339Q1373 -315 1408 -302Q1444 -288 1478 -288H2340Q2370 -288 2391 -267Q2412 -246 2412 -216Q2412 -186 2391 -165Q2370 -144 2340 -144H1478Q1415 -144 1354 -168Q1292 -192 1247 -237L975 -509Z\"/></path>' },\n  { id:'bee', name:'蜜蜂', vb:'210 -2022.5 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2296 -991Q2373 -902 2431 -800Q2489 -698 2525 -586Q2538 -547 2547 -510Q2556 -473 2556 -431Q2556 -356 2528 -290Q2499 -225 2450 -176Q2400 -128 2334 -100Q2268 -72 2193 -72Q2196 -54 2196 -37Q2196 0 2182 33Q2168 66 2144 90Q2120 115 2087 130Q2054 144 2017 144Q1943 144 1890 91L1674 -125Q1645 -154 1634 -188Q1622 -221 1622 -262Q1578 -292 1538 -327Q1497 -362 1460 -400Q1446 -395 1433 -390Q1420 -385 1406 -381V-252Q1406 -211 1387 -171L1279 44Q1256 91 1213 118Q1170 144 1118 144Q1081 144 1048 130Q1016 115 992 90Q967 66 953 34Q939 1 939 -36Q939 -65 946 -88Q954 -111 968 -137L732 -19Q692 0 651 0Q614 0 582 -14Q549 -28 524 -52Q500 -77 486 -110Q472 -143 472 -180Q472 -232 498 -274Q525 -317 571 -340L759 -435V-450L687 -418L628 -444Q598 -458 569 -476Q540 -493 514 -512Q458 -552 411 -601Q364 -650 330 -706Q295 -763 276 -828Q256 -892 256 -963Q256 -1039 283 -1110Q310 -1181 362 -1238Q314 -1260 285 -1304Q256 -1349 256 -1402Q256 -1439 270 -1472Q284 -1504 308 -1528Q333 -1553 366 -1567Q399 -1581 436 -1581H472Q527 -1581 578 -1565Q629 -1549 673 -1520Q717 -1490 751 -1448Q785 -1407 805 -1356Q851 -1345 894 -1324Q936 -1304 972 -1274Q990 -1287 1008 -1298Q1027 -1308 1047 -1318L1068 -1360Q1119 -1461 1194 -1542Q1268 -1623 1360 -1680Q1451 -1736 1556 -1766Q1662 -1797 1776 -1797H2124Q2157 -1797 2190 -1786Q2222 -1776 2249 -1757Q2276 -1738 2296 -1712Q2317 -1685 2328 -1653Q2373 -1653 2414 -1637Q2454 -1621 2484 -1593Q2514 -1565 2532 -1526Q2550 -1487 2550 -1441Q2550 -1423 2547 -1405Q2527 -1280 2462 -1174Q2397 -1067 2296 -991Z\"/><path fill=\"#A6A6A6\" d=\"M1775 -1653H2124Q2153 -1653 2175 -1633Q2197 -1613 2197 -1583Q2197 -1576 2196 -1572Q2179 -1480 2134 -1403Q2090 -1326 2024 -1270Q1959 -1213 1876 -1182Q1793 -1150 1699 -1150H1124L1197 -1296Q1238 -1378 1299 -1444Q1360 -1510 1435 -1556Q1510 -1603 1596 -1628Q1683 -1653 1775 -1653Z\"/><path fill=\"#FFC83D\" d=\"M2412 -431Q2412 -374 2384 -326Q2357 -277 2309 -247L1592 -728Q1569 -681 1534 -648Q1498 -615 1454 -594Q1410 -573 1360 -564Q1311 -554 1262 -554Q1200 -554 1153 -573Q1106 -592 1066 -623Q1027 -654 991 -692Q955 -730 915 -769Q903 -815 903 -863Q903 -937 931 -1002Q959 -1068 1008 -1116Q1057 -1165 1122 -1194Q1188 -1222 1262 -1222Q1353 -1222 1432 -1179Q1512 -1136 1563 -1060Q1579 -1071 1602 -1086Q1626 -1102 1652 -1116Q1677 -1130 1702 -1140Q1727 -1150 1747 -1150Q1825 -1150 1897 -1115Q1928 -1101 1957 -1084Q1986 -1067 2015 -1049Q2015 -1029 2018 -1015Q2021 -1001 2028 -990Q2035 -979 2045 -969Q2055 -959 2069 -947Q2092 -928 2113 -917Q2134 -906 2162 -906Q2166 -906 2170 -906Q2173 -906 2178 -907Q2210 -872 2240 -833Q2269 -794 2293 -752Q2284 -728 2284 -703Q2284 -680 2290 -662Q2297 -645 2306 -626L2309 -620Q2316 -605 2322 -592Q2329 -579 2338 -570Q2346 -560 2358 -553Q2370 -546 2388 -542Q2396 -514 2404 -487Q2412 -460 2412 -431Z\"/><path fill=\"#383838\" d=\"M1913 -643 1781 -663 1761 -795 2015 -1049Q2060 -1018 2101 -983Q2142 -948 2178 -907ZM2201 -355 2067 -374 2049 -508 2293 -752Q2323 -702 2346 -650Q2370 -597 2388 -542Z\"/><path fill=\"#EBA300\" d=\"M1761 -795V-675L1913 -643L2309 -247Q2256 -216 2197 -216Q2165 -216 2134 -218Q2103 -221 2072 -226Q2065 -244 2056 -262Q2047 -281 2034 -296Q2022 -310 2005 -319Q1988 -328 1966 -328Q1936 -328 1902 -317Q1868 -306 1839 -298Q1752 -341 1673 -403Q1667 -451 1660 -478Q1652 -506 1636 -520Q1619 -535 1591 -540Q1563 -546 1517 -551L1494 -579Q1443 -542 1384 -522Q1325 -503 1262 -503Q1201 -503 1145 -522Q1089 -542 1044 -577Q998 -612 964 -661Q931 -710 915 -769Q896 -740 870 -712Q844 -683 814 -658Q784 -632 752 -610Q719 -589 687 -575Q631 -600 580 -640Q528 -680 488 -730Q448 -781 424 -840Q400 -900 400 -963Q400 -1010 416 -1053Q432 -1096 460 -1130Q489 -1165 528 -1188Q568 -1211 615 -1219Q615 -1249 604 -1276Q593 -1302 574 -1322Q555 -1343 529 -1354Q503 -1366 472 -1366H436Q421 -1366 410 -1376Q400 -1387 400 -1402Q400 -1417 410 -1428Q421 -1438 436 -1438H472Q517 -1438 556 -1421Q595 -1404 624 -1374Q653 -1345 670 -1306Q687 -1266 687 -1222H719Q772 -1222 819 -1202Q866 -1181 900 -1146Q935 -1110 955 -1063Q975 -1016 975 -963Q975 -924 966 -887Q1031 -839 1106 -815Q1182 -791 1262 -791Q1362 -791 1452 -828Q1543 -864 1614 -935L1612 -944Z\"/><path fill=\"#1F1F1F\" d=\"M1913 -643Q1853 -582 1793 -522Q1733 -463 1673 -403Q1630 -435 1591 -472Q1552 -509 1517 -551L1761 -795ZM2201 -355 2072 -226Q2011 -235 1953 -254Q1895 -272 1839 -298L2049 -508Z\"/><path fill=\"#E5E5E5\" d=\"M1985 -1510H2334Q2363 -1510 2385 -1490Q2407 -1469 2407 -1439Q2407 -1432 2406 -1428Q2389 -1336 2344 -1259Q2300 -1182 2234 -1126Q2169 -1069 2086 -1038Q2003 -1006 1909 -1006H1334L1407 -1152Q1448 -1234 1509 -1300Q1570 -1367 1645 -1414Q1720 -1460 1806 -1485Q1893 -1510 1985 -1510Z\"/><path fill=\"#757575\" d=\"M651 -144Q636 -144 626 -154Q615 -165 615 -180Q615 -202 635 -212L903 -346V-539Q903 -555 913 -565L1057 -708Q1067 -718 1082 -718Q1097 -718 1108 -708Q1118 -698 1118 -683Q1118 -668 1108 -658L975 -524V-324Q975 -314 970 -305Q964 -296 955 -291L667 -148Q660 -144 651 -144ZM1118 0Q1104 0 1093 -11Q1082 -22 1082 -36Q1082 -42 1089 -58Q1096 -75 1106 -98Q1117 -120 1130 -145Q1143 -170 1155 -193Q1167 -216 1176 -234Q1186 -252 1190 -260V-683Q1190 -698 1200 -708Q1211 -719 1226 -719Q1241 -719 1252 -708Q1262 -698 1262 -683V-252Q1262 -246 1255 -229Q1248 -212 1237 -189Q1226 -166 1212 -140Q1199 -113 1187 -89Q1175 -65 1165 -46Q1155 -28 1151 -20Q1141 0 1118 0ZM2017 0Q2002 0 1991 -11L1776 -226Q1765 -237 1765 -252V-524L1704 -586Q1693 -597 1693 -611Q1693 -626 1704 -636Q1715 -647 1729 -647Q1745 -647 1755 -637L1827 -565Q1837 -555 1837 -539V-267L2042 -62Q2052 -52 2052 -36Q2052 -22 2042 -11Q2031 0 2017 0Z\"/><path fill=\"#000000\" d=\"M615 -1078Q645 -1078 666 -1057Q687 -1036 687 -1006V-935Q687 -905 666 -884Q645 -863 615 -863Q586 -863 564 -884Q543 -906 543 -935V-1006Q543 -1035 564 -1056Q586 -1078 615 -1078Z\"/></path>' },\n  { id:'butterfly', name:'蝴蝶', vb:'210 -1843 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M1909 395Q1820 395 1757 332L1549 124L1537 136Q1517 145 1503 153Q1489 161 1475 166Q1461 172 1445 176Q1429 179 1406 179Q1367 179 1330 165Q1292 151 1263 124L1055 332Q992 395 903 395Q799 395 708 356Q616 316 548 248Q479 179 440 88Q400 -4 400 -108Q400 -174 417 -236Q434 -299 467 -356Q419 -378 380 -412Q341 -446 314 -488Q286 -531 271 -580Q256 -630 256 -683V-1402Q256 -1462 278 -1514Q301 -1566 340 -1605Q379 -1644 431 -1666Q483 -1689 543 -1689Q600 -1689 653 -1667Q706 -1645 746 -1605L1325 -1027Q1349 -1037 1374 -1040Q1398 -1042 1424 -1042Q1440 -1042 1456 -1037Q1473 -1032 1487 -1027L2065 -1605Q2105 -1645 2158 -1667Q2212 -1689 2269 -1689Q2329 -1689 2381 -1666Q2433 -1644 2472 -1605Q2511 -1566 2534 -1514Q2556 -1462 2556 -1402V-683Q2556 -630 2541 -580Q2526 -531 2498 -488Q2471 -446 2432 -412Q2393 -378 2345 -356Q2377 -299 2394 -236Q2412 -174 2412 -108Q2412 -4 2372 88Q2333 179 2264 248Q2196 316 2104 356Q2013 395 1909 395Z\"/><path fill=\"#F7630C\" d=\"M2161 -287Q2181 -279 2200 -271Q2220 -263 2238 -252Q2254 -215 2262 -173L2121 99L1858 230L1765 137L1734 16L1693 65L1406 -222L1119 65L1083 36L1045 139L954 230L716 89L550 -173Q558 -215 574 -252L641 -283Q635 -294 629 -304Q623 -314 616 -324Q655 -378 712 -414Q770 -450 836 -461Q853 -464 870 -464Q886 -464 903 -467Q1006 -485 1106 -509Q1207 -533 1309 -556H626Q623 -555 616 -555Q590 -555 572 -575Q555 -595 555 -621V-1372L615 -1526Q623 -1521 630 -1516Q638 -1510 645 -1503L977 -1172L1007 -1061L1044 -1104L1334 -814V-562L1406 -577L1478 -562V-814L1765 -1102L1810 -1068L1837 -1174L2167 -1503Q2174 -1510 2182 -1516Q2189 -1521 2197 -1526L2261 -1504V-601L2276 -599Q2276 -570 2254 -550Q2233 -529 2204 -529H1609Q1684 -515 1758 -498Q1833 -480 1909 -467Q1926 -464 1942 -464Q1959 -464 1976 -461Q2042 -450 2100 -413Q2157 -376 2197 -323Q2189 -312 2180 -303Q2172 -294 2161 -287Z\"/><path fill=\"#383838\" d=\"M2269 -1546Q2299 -1546 2325 -1534Q2351 -1523 2370 -1504Q2390 -1484 2401 -1458Q2412 -1432 2412 -1402V-683Q2412 -638 2395 -599Q2378 -560 2349 -530Q2320 -501 2281 -484Q2242 -467 2197 -467H1600L1744 -324H2195Q2219 -289 2237 -252H1816L2078 10L2262 -173Q2268 -141 2268 -108Q2268 -34 2240 32Q2211 97 2162 146Q2114 194 2048 222Q1983 251 1909 251Q1879 251 1858 230L2027 61L1765 -201V137L1693 65V-273L1542 -424L1476 -27Q1471 0 1453 18Q1435 36 1406 36Q1377 36 1359 18Q1341 0 1336 -27L1270 -424L1118 -273V65L1047 137V-201L784 61L954 230Q933 251 903 251Q829 251 764 222Q698 194 649 146Q600 97 572 32Q543 -34 543 -108Q543 -125 545 -141Q547 -157 550 -173L734 10L996 -252H574Q582 -271 592 -289Q603 -307 616 -324H1068L1211 -467H615Q570 -467 531 -484Q492 -501 463 -530Q434 -560 417 -599Q400 -638 400 -683V-1402Q400 -1432 411 -1458Q422 -1484 442 -1504Q461 -1523 487 -1534Q513 -1546 543 -1546Q562 -1546 580 -1540Q598 -1535 615 -1526V-1237L975 -878V-1174L1047 -1102V-806L1241 -611H1262L1339 -852Q1346 -873 1365 -886Q1384 -899 1406 -899Q1428 -899 1447 -886Q1466 -873 1473 -852L1550 -611H1571L1765 -806V-1102L1837 -1174V-878L2197 -1237V-1526Q2214 -1535 2232 -1540Q2250 -1546 2269 -1546ZM687 -611H1140L996 -755H615V-683Q615 -653 636 -632Q657 -611 687 -611ZM2197 -683V-755H1816L1672 -611H2125Q2154 -611 2176 -632Q2197 -654 2197 -683ZM2197 -827V-1135L1888 -827ZM615 -1135V-827H924Z\"/><path fill=\"#FFFFFF\" d=\"M508 -1402Q522 -1402 532 -1391Q543 -1380 543 -1366Q543 -1352 532 -1341Q522 -1330 508 -1330Q493 -1330 482 -1340Q472 -1351 472 -1366Q472 -1381 482 -1392Q493 -1402 508 -1402ZM508 -1186Q522 -1186 532 -1175Q543 -1164 543 -1150Q543 -1136 532 -1125Q522 -1114 508 -1114Q493 -1114 482 -1124Q472 -1135 472 -1150Q472 -1165 482 -1176Q493 -1186 508 -1186ZM508 -970Q522 -970 532 -960Q543 -949 543 -935Q543 -921 532 -910Q522 -899 508 -899Q493 -899 482 -910Q472 -920 472 -935Q472 -949 483 -960Q494 -970 508 -970ZM508 -755Q522 -755 532 -744Q543 -733 543 -719Q543 -705 532 -694Q522 -683 508 -683Q493 -683 482 -694Q472 -704 472 -719Q472 -734 482 -744Q493 -755 508 -755ZM651 -36Q666 -36 676 -26Q687 -15 687 0Q687 15 676 26Q666 36 651 36Q636 36 626 26Q615 15 615 0Q615 -15 626 -26Q636 -36 651 -36ZM795 108Q810 108 820 118Q831 129 831 144Q831 158 820 168Q809 179 795 179Q781 179 770 168Q759 158 759 144Q759 129 770 118Q780 108 795 108ZM2304 -1330Q2290 -1330 2279 -1341Q2268 -1352 2268 -1366Q2268 -1380 2279 -1391Q2290 -1402 2304 -1402Q2319 -1402 2330 -1392Q2340 -1381 2340 -1366Q2340 -1351 2330 -1340Q2319 -1330 2304 -1330ZM2304 -1186Q2319 -1186 2330 -1176Q2340 -1165 2340 -1150Q2340 -1135 2330 -1124Q2319 -1114 2304 -1114Q2290 -1114 2279 -1125Q2268 -1136 2268 -1150Q2268 -1164 2279 -1175Q2290 -1186 2304 -1186ZM2304 -970Q2318 -970 2329 -960Q2340 -949 2340 -935Q2340 -920 2330 -910Q2319 -899 2304 -899Q2290 -899 2279 -910Q2268 -921 2268 -935Q2268 -949 2279 -960Q2290 -970 2304 -970ZM2304 -755Q2319 -755 2330 -744Q2340 -734 2340 -719Q2340 -704 2330 -694Q2319 -683 2304 -683Q2290 -683 2279 -694Q2268 -705 2268 -719Q2268 -733 2279 -744Q2290 -755 2304 -755ZM2161 -36Q2176 -36 2186 -26Q2197 -15 2197 0Q2197 15 2186 26Q2176 36 2161 36Q2146 36 2136 26Q2125 15 2125 0Q2125 -15 2136 -26Q2146 -36 2161 -36ZM2017 108Q2032 108 2042 118Q2053 129 2053 144Q2053 158 2042 168Q2031 179 2017 179Q2003 179 1992 168Q1981 158 1981 144Q1981 129 1992 118Q2002 108 2017 108Z\"/></path>' },\n  { id:'fish', name:'小鱼', vb:'209 -1915 2393 2393', svg:\n    '<path fill=\"#000000\" d=\"M255 -767Q255 -785 260 -806Q266 -827 274 -848Q282 -870 292 -890Q302 -910 310 -926Q415 -1127 582 -1236Q750 -1344 975 -1366Q1016 -1456 1087 -1524Q1158 -1591 1246 -1636Q1333 -1680 1430 -1702Q1528 -1725 1622 -1725H1909V-1325Q1987 -1296 2054 -1247Q2120 -1198 2168 -1131Q2202 -1160 2235 -1178Q2268 -1196 2302 -1206Q2337 -1216 2375 -1220Q2413 -1223 2456 -1223Q2481 -1223 2506 -1222Q2531 -1222 2556 -1222V72H2470Q2419 72 2375 68Q2331 64 2292 52Q2252 39 2215 16Q2178 -6 2141 -44Q2107 -11 2066 13Q2026 37 1981 51V287Q1955 287 1930 288Q1905 288 1879 288Q1808 288 1746 278Q1684 267 1622 230V287H1478Q1356 287 1268 230Q1181 172 1118 72Q979 70 858 32Q736 -7 636 -78Q535 -149 456 -250Q377 -350 322 -476Q292 -545 274 -618Q255 -691 255 -767Z\"/><path fill=\"#006F94\" d=\"M1765 -1438Q1733 -1438 1702 -1429Q1671 -1420 1644 -1403Q1617 -1386 1596 -1362Q1575 -1337 1564 -1307Q1556 -1286 1555 -1265Q1554 -1244 1550 -1222Q1544 -1187 1520 -1165Q1495 -1143 1462 -1130Q1430 -1117 1394 -1112Q1359 -1108 1330 -1108Q1304 -1108 1276 -1111Q1248 -1114 1221 -1122Q1194 -1130 1171 -1144Q1148 -1159 1133 -1182Q1127 -1191 1122 -1201Q1118 -1211 1118 -1222Q1118 -1228 1122 -1241Q1126 -1254 1132 -1268Q1138 -1282 1144 -1296Q1150 -1309 1153 -1315Q1188 -1384 1238 -1434Q1287 -1485 1348 -1518Q1408 -1550 1478 -1566Q1547 -1581 1622 -1581H1765ZM1550 -72Q1560 -123 1598 -156Q1637 -190 1690 -190Q1719 -190 1742 -180Q1764 -171 1782 -154Q1799 -138 1812 -117Q1826 -96 1837 -72V144Q1788 144 1743 128Q1698 111 1660 82Q1622 53 1594 14Q1565 -26 1550 -72ZM1478 144Q1429 144 1384 128Q1338 111 1300 82Q1262 53 1234 14Q1205 -26 1190 -72Q1194 -97 1208 -117Q1223 -137 1243 -150Q1263 -164 1288 -171Q1312 -178 1336 -178Q1383 -178 1416 -160Q1449 -142 1470 -99Q1473 -93 1476 -86Q1478 -79 1478 -72Z\"/><path fill=\"#00BCF2\" d=\"M2125 -791Q2137 -840 2162 -892Q2187 -943 2224 -984Q2261 -1025 2308 -1052Q2355 -1078 2412 -1078V-575L2325 -463H1765L1181 -171Q1146 -153 1115 -140Q1084 -126 1052 -116Q1021 -107 988 -102Q954 -97 914 -97Q908 -97 892 -102Q877 -107 860 -114Q842 -120 826 -126Q810 -133 803 -136Q733 -167 676 -213Q619 -259 574 -316Q528 -372 494 -438Q459 -503 435 -574Q423 -609 414 -645Q404 -681 400 -719H615L492 -903Q547 -984 615 -1044Q683 -1103 762 -1143Q842 -1183 932 -1202Q1021 -1222 1118 -1222H1693Q1730 -1222 1766 -1215Q1803 -1208 1838 -1197Q1984 -1149 2054 -1046Q2125 -943 2125 -791Z\"/><path fill=\"#FFFFFF\" d=\"M1981 -863Q2011 -863 2032 -842Q2053 -821 2053 -791Q2053 -761 2032 -740Q2011 -719 1981 -719Q1951 -719 1930 -740Q1909 -761 1909 -791Q1909 -821 1930 -842Q1951 -863 1981 -863ZM1765 -1078Q1795 -1078 1816 -1057Q1837 -1036 1837 -1006Q1837 -977 1816 -956Q1794 -935 1765 -935Q1736 -935 1714 -956Q1693 -977 1693 -1006Q1693 -1035 1714 -1056Q1736 -1078 1765 -1078ZM1190 -1078Q1220 -1078 1241 -1057Q1262 -1036 1262 -1006Q1262 -977 1240 -956Q1219 -935 1190 -935Q1161 -935 1140 -956Q1118 -977 1118 -1006Q1118 -1035 1140 -1056Q1161 -1078 1190 -1078ZM1478 -1078Q1508 -1078 1529 -1057Q1550 -1036 1550 -1006Q1550 -977 1528 -956Q1507 -935 1478 -935Q1449 -935 1428 -956Q1406 -977 1406 -1006Q1406 -1036 1427 -1057Q1448 -1078 1478 -1078Z\"/><path fill=\"#000000\" d=\"M939 -1006Q961 -1006 980 -998Q1000 -989 1015 -974Q1030 -960 1038 -940Q1047 -921 1047 -899V-755Q1047 -733 1038 -714Q1030 -694 1015 -679Q1000 -664 980 -656Q961 -647 939 -647Q916 -647 896 -656Q877 -664 862 -678Q848 -693 840 -712Q831 -732 831 -755V-899Q831 -921 840 -941Q848 -961 863 -975Q878 -989 898 -998Q917 -1006 939 -1006Z\"/><path fill=\"#006F94\" d=\"M1262 -575 1478 -863Q1523 -847 1562 -818Q1602 -790 1631 -752Q1660 -714 1676 -669Q1693 -624 1693 -575Q1681 -547 1658 -527Q1635 -507 1606 -494Q1578 -481 1546 -474Q1515 -468 1487 -468Q1456 -468 1424 -474Q1391 -481 1361 -494Q1331 -508 1305 -528Q1279 -548 1262 -575Z\"/><path fill=\"#B3DBF2\" d=\"M1262 -575H2412V-72Q2355 -72 2308 -98Q2261 -125 2224 -166Q2187 -208 2162 -259Q2137 -310 2125 -360Q2125 -333 2120 -306Q2114 -280 2105 -254Q2073 -160 2004 -116Q1934 -72 1837 -72H1118Q1013 -72 914 -97Q991 -122 1055 -170Q1119 -217 1165 -280Q1211 -343 1236 -418Q1262 -494 1262 -575Z\"/></path>' },\n  { id:'snail', name:'蜗牛', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M256 -431Q256 -549 288 -654Q321 -758 380 -846Q438 -934 518 -1004Q599 -1074 695 -1122Q791 -1171 898 -1196Q1006 -1222 1119 -1222Q1199 -1222 1273 -1209Q1244 -1245 1228 -1280Q1211 -1315 1203 -1352Q1195 -1388 1192 -1427Q1190 -1466 1190 -1510Q1190 -1584 1218 -1650Q1247 -1715 1296 -1764Q1345 -1812 1410 -1840Q1476 -1869 1550 -1869Q1635 -1869 1710 -1831Q1786 -1793 1837 -1725Q1888 -1793 1964 -1831Q2040 -1869 2125 -1869Q2199 -1869 2264 -1840Q2330 -1812 2378 -1764Q2427 -1715 2456 -1650Q2484 -1584 2484 -1510V-1438Q2484 -1396 2473 -1355Q2462 -1314 2443 -1276Q2424 -1239 2398 -1206Q2371 -1172 2340 -1145V-1120Q2389 -1099 2429 -1065Q2469 -1031 2497 -988Q2525 -945 2540 -894Q2556 -844 2556 -791Q2556 -737 2540 -687Q2525 -637 2496 -594Q2468 -551 2428 -517Q2389 -483 2340 -461V-144Q2340 -54 2318 26Q2296 107 2254 174Q2211 242 2147 295Q2083 348 1999 383Q1943 406 1884 418Q1825 431 1765 431H256V287Q256 285 258 279Q259 273 262 266Q264 260 266 254Q268 248 269 245Q293 182 324 124Q355 65 404 17Q332 -80 294 -195Q256 -310 256 -431Z\"/><path fill=\"#F7B189\" d=\"M831 0 1478 -609V-1222Q1448 -1237 1422 -1260Q1395 -1282 1376 -1310Q1356 -1339 1345 -1371Q1334 -1403 1334 -1438V-1510Q1334 -1555 1351 -1594Q1368 -1633 1398 -1662Q1427 -1691 1466 -1708Q1505 -1725 1550 -1725Q1595 -1725 1634 -1708Q1673 -1691 1702 -1662Q1731 -1633 1748 -1594Q1765 -1555 1765 -1510V-1438Q1765 -1404 1754 -1372Q1742 -1339 1722 -1311Q1703 -1283 1677 -1260Q1651 -1237 1622 -1222Q1622 -1174 1638 -1134Q1653 -1095 1682 -1066Q1710 -1038 1750 -1022Q1789 -1006 1837 -1006Q1884 -1006 1924 -1022Q1964 -1038 1992 -1066Q2021 -1095 2037 -1135Q2053 -1175 2053 -1222Q2023 -1237 1996 -1260Q1970 -1282 1950 -1310Q1931 -1339 1920 -1371Q1909 -1403 1909 -1438V-1510Q1909 -1555 1926 -1594Q1943 -1633 1972 -1662Q2002 -1691 2041 -1708Q2080 -1725 2125 -1725Q2170 -1725 2209 -1708Q2248 -1691 2277 -1662Q2306 -1633 2323 -1594Q2340 -1555 2340 -1510V-1438Q2340 -1404 2328 -1372Q2317 -1339 2298 -1311Q2278 -1283 2252 -1260Q2226 -1237 2197 -1222V-1006Q2242 -1006 2281 -989Q2320 -972 2349 -943Q2378 -914 2395 -875Q2412 -836 2412 -791Q2412 -746 2395 -707Q2378 -668 2349 -638Q2320 -609 2281 -592Q2242 -575 2197 -575V-144Q2197 7 2129 108Q2061 210 1917 259Q1880 272 1842 280Q1804 287 1765 287H400Q422 215 465 161Q508 107 565 71Q622 35 690 18Q759 0 831 0Z\"/><path fill=\"#613D30\" d=\"M1838 -431H1550Q1550 -306 1507 -201Q1464 -96 1387 -19Q1310 58 1204 101Q1099 144 975 144Q850 144 744 101Q639 58 562 -18Q486 -95 443 -200Q400 -306 400 -431Q400 -529 428 -615Q455 -701 504 -772Q554 -844 622 -901Q689 -958 768 -997Q848 -1036 938 -1057Q1027 -1078 1119 -1078Q1208 -1078 1296 -1056Q1385 -1035 1464 -994Q1544 -954 1612 -896Q1681 -839 1731 -767Q1781 -695 1810 -610Q1838 -526 1838 -431Z\"/><path fill=\"#F7894A\" d=\"M1622 -72Q1651 -72 1672 -50Q1693 -29 1693 0Q1693 29 1672 50Q1651 72 1622 72Q1592 72 1571 51Q1550 30 1550 0Q1550 -30 1571 -51Q1592 -72 1622 -72ZM1873 -144Q1895 -144 1915 -136Q1935 -127 1950 -112Q1964 -98 1972 -78Q1981 -58 1981 -36Q1981 -14 1972 6Q1964 25 1949 40Q1934 55 1914 64Q1895 72 1873 72Q1851 72 1832 64Q1812 55 1797 40Q1782 25 1774 6Q1765 -14 1765 -36Q1765 -58 1774 -78Q1782 -97 1797 -112Q1812 -127 1832 -136Q1851 -144 1873 -144ZM1909 -216Q1879 -216 1858 -237Q1837 -258 1837 -288Q1837 -317 1858 -338Q1880 -360 1909 -360Q1938 -360 1960 -338Q1981 -317 1981 -288Q1981 -258 1960 -237Q1939 -216 1909 -216Z\"/><path fill=\"#000000\" d=\"M2125 -1581Q2154 -1581 2176 -1560Q2197 -1539 2197 -1510V-1438Q2197 -1409 2176 -1388Q2154 -1366 2125 -1366Q2095 -1366 2074 -1387Q2053 -1408 2053 -1438V-1510Q2053 -1539 2074 -1560Q2096 -1581 2125 -1581ZM1550 -1581Q1579 -1581 1600 -1560Q1622 -1539 1622 -1510V-1438Q1622 -1409 1600 -1388Q1579 -1366 1550 -1366Q1520 -1366 1499 -1387Q1478 -1408 1478 -1438V-1510Q1478 -1539 1500 -1560Q1521 -1581 1550 -1581Z\"/><path fill=\"#8E562E\" d=\"M1011 -863Q1093 -863 1165 -832Q1237 -801 1290 -747Q1344 -693 1375 -621Q1406 -549 1406 -467Q1406 -385 1375 -313Q1344 -241 1290 -188Q1237 -134 1165 -103Q1093 -72 1011 -72Q929 -72 857 -103Q785 -134 731 -188Q677 -241 646 -313Q615 -385 615 -467Q615 -549 646 -621Q677 -693 731 -747Q785 -801 857 -832Q929 -863 1011 -863ZM1011 -360Q1033 -360 1052 -368Q1072 -377 1086 -392Q1101 -406 1110 -426Q1118 -445 1118 -467Q1118 -489 1110 -508Q1101 -528 1087 -543Q1073 -558 1053 -566Q1033 -575 1011 -575Q988 -575 968 -566Q949 -558 934 -544Q920 -529 912 -509Q903 -489 903 -467Q903 -444 912 -424Q920 -405 935 -391Q950 -377 970 -368Q989 -360 1011 -360Z\"/></path>' },\n  { id:'crab', name:'螃蟹', vb:'210 -1879 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2556 -360Q2556 -315 2539 -276Q2522 -237 2492 -208Q2463 -178 2424 -161Q2385 -144 2340 -144H2286L2421 -9Q2484 56 2484 144Q2484 189 2467 228Q2450 267 2420 296Q2391 325 2352 342Q2313 359 2268 359Q2223 359 2182 341Q2142 323 2111 291Q2099 322 2078 348Q2058 374 2032 392Q2005 411 1974 421Q1942 431 1909 431Q1859 431 1816 410Q1772 388 1741 350L1518 72H1294L1071 350Q1040 388 996 410Q953 431 903 431Q834 431 780 393Q725 355 701 291Q669 323 628 341Q588 359 543 359Q498 359 459 342Q420 325 391 296Q362 267 345 228Q328 189 328 144Q328 56 391 -9L526 -144H472Q427 -144 388 -161Q349 -178 320 -208Q290 -237 273 -276Q256 -315 256 -360Q256 -420 286 -470Q315 -519 366 -548Q328 -583 306 -624Q284 -665 284 -719Q284 -755 296 -788Q307 -821 328 -848Q348 -876 376 -896Q405 -916 440 -926Q420 -980 410 -1036Q400 -1093 400 -1150Q400 -1239 423 -1322Q446 -1404 488 -1476Q531 -1548 590 -1607Q649 -1666 721 -1708Q793 -1751 876 -1774Q958 -1797 1047 -1797H1765Q1851 -1797 1932 -1774Q2013 -1751 2085 -1710Q2157 -1669 2217 -1611Q2277 -1553 2320 -1482Q2364 -1412 2388 -1332Q2412 -1251 2412 -1164Q2412 -1103 2402 -1043Q2393 -983 2372 -926Q2406 -916 2435 -896Q2464 -876 2484 -848Q2505 -821 2516 -788Q2528 -755 2528 -719Q2528 -665 2506 -624Q2484 -583 2446 -548Q2497 -519 2526 -470Q2556 -420 2556 -360Z\"/><path fill=\"#F7B189\" d=\"M1334 -1653 1047 -1438H1264Q1263 -1417 1255 -1398Q1247 -1379 1236 -1362Q1205 -1315 1154 -1287Q1104 -1259 1046 -1244Q987 -1230 926 -1226Q865 -1222 814 -1222Q779 -1222 754 -1205Q730 -1188 730 -1150Q730 -1122 751 -1099L975 -863L1047 -647Q943 -647 851 -686Q759 -726 690 -794Q622 -862 582 -954Q543 -1046 543 -1150Q543 -1179 549 -1208Q555 -1237 565 -1265Q608 -1386 694 -1442Q779 -1499 906 -1499Q911 -1509 916 -1519Q920 -1529 926 -1538Q930 -1545 945 -1560Q960 -1575 978 -1592Q997 -1610 1016 -1626Q1035 -1642 1047 -1653ZM1913 -1493Q2035 -1493 2122 -1438Q2210 -1382 2249 -1263Q2258 -1235 2263 -1207Q2268 -1179 2268 -1150Q2268 -1046 2228 -954Q2189 -863 2120 -794Q2052 -726 1960 -686Q1869 -647 1765 -647L1836 -863L2061 -1099Q2082 -1122 2082 -1150Q2082 -1173 2073 -1188Q2064 -1202 2050 -1210Q2036 -1217 2018 -1220Q1999 -1222 1980 -1222Q1931 -1222 1873 -1227Q1815 -1232 1758 -1247Q1702 -1262 1654 -1290Q1605 -1317 1576 -1362Q1565 -1379 1557 -1398Q1549 -1417 1548 -1438H1765L1478 -1653H1765Q1802 -1613 1838 -1572Q1875 -1532 1913 -1493ZM1961 -218Q1980 -218 1999 -214Q2018 -209 2032 -195L2319 93Q2340 114 2340 144Q2340 173 2318 194Q2297 215 2268 215Q2239 215 2218 194L1951 -72H1765L1965 171Q1981 192 1981 216Q1981 246 1960 266Q1939 287 1909 287Q1875 287 1853 260L1587 -72L1614 -212Q1702 -214 1788 -216Q1873 -218 1961 -218ZM1212 -208 1225 -72 959 260Q937 287 903 287Q873 287 852 266Q831 246 831 216Q831 192 847 171L1047 -72H861L594 194Q573 215 543 215Q514 215 493 194Q472 173 472 144Q472 114 493 93L780 -195Q801 -216 831 -216Q927 -216 1022 -213Q1116 -210 1212 -208ZM2126 -431H2340Q2369 -431 2390 -410Q2412 -389 2412 -360Q2412 -330 2391 -309Q2370 -288 2340 -288H1909Q1879 -288 1858 -309Q1837 -330 1837 -360L2261 -770Q2284 -791 2312 -791Q2342 -791 2363 -770Q2384 -749 2384 -719Q2384 -689 2363 -668ZM903 -288H472Q442 -288 421 -309Q400 -330 400 -360Q400 -389 422 -410Q443 -431 472 -431H686L449 -668Q428 -689 428 -719Q428 -749 449 -770Q470 -791 500 -791Q528 -791 551 -770L975 -360Q975 -331 954 -310Q932 -288 903 -288Z\"/><path fill=\"#F7630C\" d=\"M1622 -935Q1664 -935 1707 -928Q1750 -920 1790 -906Q1961 -849 2043 -730Q2125 -611 2125 -431L1765 -72H1047L687 -431Q687 -609 769 -729Q851 -849 1022 -906Q1063 -920 1106 -928Q1148 -935 1191 -935Q1191 -946 1190 -956Q1190 -965 1190 -976Q1190 -995 1192 -1014Q1195 -1032 1202 -1046Q1210 -1060 1224 -1069Q1238 -1078 1262 -1078Q1286 -1078 1300 -1068Q1315 -1059 1322 -1044Q1330 -1029 1332 -1010Q1334 -991 1334 -972V-935H1478V-972Q1478 -991 1480 -1010Q1482 -1029 1490 -1044Q1497 -1059 1512 -1068Q1526 -1078 1550 -1078Q1574 -1078 1588 -1068Q1603 -1059 1610 -1044Q1618 -1029 1620 -1010Q1622 -991 1622 -972ZM1047 -1438H903Q836 -1438 772 -1420Q709 -1403 659 -1368Q609 -1332 578 -1278Q546 -1223 543 -1150Q543 -1254 583 -1346Q623 -1437 692 -1506Q760 -1574 852 -1614Q943 -1653 1047 -1653ZM1765 -1653Q1867 -1653 1956 -1614Q2046 -1576 2114 -1510Q2182 -1444 2223 -1355Q2264 -1266 2268 -1165Q2266 -1187 2260 -1208Q2253 -1229 2245 -1249Q2218 -1315 2174 -1353Q2131 -1391 2078 -1410Q2024 -1429 1963 -1434Q1902 -1438 1841 -1438H1765Z\"/><path fill=\"#F03A17\" d=\"M1190 -719Q1220 -719 1246 -708Q1272 -696 1292 -676Q1311 -657 1322 -631Q1334 -605 1334 -575Q1334 -545 1322 -519Q1311 -493 1292 -474Q1272 -454 1246 -442Q1220 -431 1190 -431Q1160 -431 1134 -442Q1108 -454 1088 -474Q1069 -493 1058 -519Q1047 -545 1047 -575Q1047 -605 1058 -631Q1069 -657 1088 -676Q1108 -696 1134 -708Q1160 -719 1190 -719ZM1514 -431Q1536 -431 1556 -422Q1575 -414 1590 -400Q1605 -385 1614 -366Q1622 -346 1622 -324Q1622 -302 1614 -282Q1605 -263 1590 -248Q1575 -233 1556 -224Q1536 -216 1514 -216Q1491 -216 1472 -224Q1452 -233 1438 -248Q1423 -262 1414 -282Q1406 -301 1406 -324Q1406 -346 1414 -366Q1423 -386 1438 -400Q1453 -414 1472 -422Q1492 -431 1514 -431ZM1765 -575Q1795 -575 1816 -554Q1837 -533 1837 -503Q1837 -474 1816 -452Q1794 -431 1765 -431Q1736 -431 1714 -452Q1693 -474 1693 -503Q1693 -532 1714 -554Q1736 -575 1765 -575Z\"/></path>' },\n  { id:'unicorn', name:'独角兽', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M1717 -1711Q1838 -1691 1947 -1644Q2056 -1597 2150 -1528Q2243 -1458 2318 -1369Q2393 -1280 2446 -1176Q2499 -1073 2528 -957Q2556 -841 2556 -719V431H1188L1404 -72H1322L1258 -9Q1246 85 1202 166Q1158 246 1092 305Q1025 364 940 398Q854 431 759 431Q655 431 564 392Q472 352 404 284Q335 215 296 124Q256 32 256 -72Q256 -141 274 -202Q293 -263 325 -323L575 -791H412L480 -983Q492 -1016 508 -1046Q525 -1076 544 -1105Q564 -1134 584 -1162Q605 -1191 623 -1220L313 -1532Q285 -1560 270 -1596Q256 -1633 256 -1672Q256 -1713 272 -1749Q287 -1785 314 -1812Q341 -1838 377 -1854Q413 -1869 454 -1869Q518 -1869 570 -1831L917 -1579Q995 -1636 1085 -1672Q1175 -1707 1272 -1719Q1283 -1752 1304 -1780Q1324 -1808 1351 -1828Q1378 -1847 1410 -1858Q1443 -1869 1478 -1869Q1520 -1869 1553 -1854Q1586 -1840 1614 -1818Q1642 -1795 1667 -1767Q1692 -1739 1717 -1711Z\"/><path fill=\"#FFFFFF\" d=\"M2038 -1371 2096 -1176Q2103 -1152 2112 -1128Q2122 -1103 2125 -1078L2269 192Q2263 195 2240 203Q2216 211 2184 222Q2153 232 2118 244Q2082 255 2052 264Q2022 274 2002 280Q1981 287 1979 287H1406L1622 -216H1262L1118 -72Q1118 2 1090 68Q1061 133 1012 182Q964 230 898 258Q833 287 759 287Q685 287 620 259Q554 231 505 182Q456 133 428 68Q400 2 400 -72Q400 -121 413 -164Q426 -208 449 -251L1047 -1366H1120L1124 -1374L1405 -1579V-1616Q1405 -1635 1407 -1654Q1409 -1674 1416 -1690Q1424 -1706 1438 -1716Q1453 -1725 1478 -1725Q1500 -1725 1522 -1706Q1545 -1688 1567 -1663Q1589 -1638 1610 -1613Q1630 -1588 1648 -1575Q1677 -1554 1712 -1539Q1746 -1524 1778 -1507Z\"/><path fill=\"#757575\" d=\"M543 0Q570 -58 593 -118Q616 -177 647 -234Q661 -260 682 -274Q703 -287 734 -287Q776 -287 804 -260Q831 -233 831 -191Q831 -160 817 -140Q803 -119 777 -105Q721 -74 661 -50Q601 -27 543 0Z\"/><path fill=\"#31D2F7\" d=\"M1647 -1576Q1756 -1564 1855 -1526Q1954 -1488 2039 -1430Q2124 -1371 2193 -1294Q2262 -1216 2310 -1125Q2359 -1034 2386 -931Q2412 -828 2412 -719V287H1979Q2048 235 2086 160Q2125 86 2125 0H1684Q1753 -38 1808 -92Q1863 -146 1902 -211Q1940 -276 1960 -350Q1981 -425 1981 -503V-1150Q1981 -1170 1974 -1190Q1968 -1209 1958 -1228Q1947 -1247 1934 -1264Q1922 -1280 1909 -1294ZM1406 -1581V-1366Q1387 -1318 1352 -1268Q1317 -1217 1270 -1169Q1224 -1121 1170 -1078Q1115 -1036 1058 -1004Q1000 -972 942 -954Q884 -935 831 -935H615Q633 -972 656 -1008Q678 -1044 702 -1079Q725 -1114 748 -1149Q771 -1184 792 -1220Q806 -1245 820 -1269Q833 -1293 850 -1316Q895 -1379 954 -1428Q1012 -1477 1080 -1511Q1147 -1545 1221 -1563Q1295 -1581 1372 -1581Z\"/><path fill=\"#FFC83D\" d=\"M454 -1725Q473 -1725 486 -1715L1024 -1325Q1045 -1310 1056 -1286Q1068 -1263 1068 -1237Q1068 -1215 1060 -1196Q1051 -1176 1036 -1161Q1021 -1146 1002 -1138Q982 -1129 960 -1129Q939 -1129 918 -1138Q898 -1146 883 -1161L415 -1633Q400 -1648 400 -1671Q400 -1694 416 -1710Q431 -1725 454 -1725Z\"/><path fill=\"#000000\" d=\"M1298 -1078Q1320 -1078 1340 -1070Q1359 -1061 1374 -1047Q1389 -1033 1398 -1013Q1406 -993 1406 -971V-827Q1406 -804 1398 -784Q1389 -765 1374 -750Q1360 -736 1340 -728Q1320 -719 1298 -719Q1276 -719 1256 -728Q1237 -736 1222 -751Q1207 -766 1198 -786Q1190 -805 1190 -827V-971Q1190 -993 1198 -1012Q1207 -1032 1222 -1046Q1237 -1061 1256 -1070Q1276 -1078 1298 -1078Z\"/></path>' },\n  { id:'dragon', name:'小龙', vb:'210 -1843 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M2556 -288Q2556 -234 2536 -183Q2517 -132 2481 -92Q2474 -21 2450 44Q2425 108 2386 164Q2346 219 2294 264Q2241 309 2178 342Q2141 362 2098 378Q2056 394 2012 406Q1967 418 1922 424Q1878 431 1836 431H616L688 359H256L507 49Q463 5 430 -48Q397 -102 374 -161Q352 -220 340 -282Q329 -345 329 -406Q329 -473 343 -538Q357 -604 384 -664Q412 -725 453 -778Q494 -831 548 -872Q514 -882 487 -902Q460 -923 440 -950Q421 -978 410 -1010Q400 -1043 400 -1078V-1366Q400 -1412 416 -1451Q433 -1490 462 -1519Q491 -1548 530 -1564Q569 -1581 615 -1581H897Q948 -1654 1024 -1690Q1100 -1725 1188 -1725H1478V-1510H1694V-1150Q1694 -1102 1687 -1056Q1680 -1010 1667 -964Q1738 -990 1806 -998Q1873 -1007 1948 -1007Q1974 -1007 2000 -1006Q2027 -1006 2053 -1006V-935H2125Q2214 -935 2292 -901Q2371 -867 2430 -808Q2488 -749 2522 -670Q2556 -592 2556 -503Z\"/><path fill=\"#F7630C\" d=\"M2125 -791Q2183 -791 2236 -768Q2288 -745 2327 -706Q2366 -666 2389 -614Q2412 -561 2412 -503V-288Q2412 -256 2402 -230Q2391 -204 2372 -184Q2352 -165 2326 -154Q2299 -144 2268 -144Q2258 -156 2236 -182Q2215 -209 2188 -242Q2161 -276 2133 -312Q2105 -349 2081 -382Q2057 -414 2041 -439Q2025 -464 2023 -475L1406 -503Q1415 -533 1429 -561Q1443 -589 1460 -615Q1540 -739 1650 -801Q1761 -863 1909 -863V-719Q1929 -741 1954 -755Q1980 -769 2008 -777Q2037 -785 2066 -788Q2096 -791 2125 -791ZM1550 -1150Q1550 -1013 1495 -910Q1440 -806 1322 -736Q1259 -699 1191 -683L1061 -1366H1550Q1550 -1331 1540 -1296Q1531 -1262 1512 -1232Q1494 -1203 1467 -1181Q1440 -1159 1404 -1150Z\"/><path fill=\"#73AA24\" d=\"M1815 -645Q1882 -645 1948 -631Q2013 -617 2072 -588Q2131 -560 2180 -516Q2230 -472 2265 -412Q2299 -353 2320 -283Q2340 -213 2340 -144Q2340 -83 2324 -30Q2307 23 2277 68Q2247 113 2204 150Q2162 187 2110 215Q2082 230 2048 243Q2014 256 1978 266Q1941 276 1904 282Q1868 287 1836 287H1548Q1563 257 1586 231Q1608 205 1636 186Q1664 166 1696 155Q1728 144 1763 144Q1809 144 1854 128Q1900 112 1936 83Q1973 54 1996 14Q2019 -27 2019 -77Q2019 -85 2018 -92Q2017 -100 2016 -108L1909 0L1888 -21L1837 0H1765L1742 -23L1693 0H1622L1595 -21L1622 -72L1847 -300Q1817 -308 1788 -308Q1764 -308 1740 -304Q1715 -300 1694 -288L1478 -164V144L1334 287L1314 264L1262 287H1190L1168 266L1118 287H1047L1018 272Q1026 258 1032 244Q1039 229 1047 215Q1052 206 1071 186Q1090 167 1113 145Q1136 123 1158 103Q1179 83 1190 72V0Q1184 -4 1178 -10Q1171 -17 1164 -23Q1157 -29 1150 -33Q1142 -37 1135 -37Q1104 -37 1092 -30Q1080 -23 1076 -12Q1073 0 1073 16Q1073 32 1066 50L903 215L884 195L831 215H759L740 190L687 215H615L587 194Q597 164 623 137Q649 110 676 84Q704 58 725 33Q746 8 746 -18Q746 -34 731 -52Q716 -70 696 -88Q676 -107 656 -124Q636 -142 627 -157Q609 -186 593 -222Q577 -258 566 -296Q554 -335 547 -374Q540 -412 540 -447Q540 -529 570 -584Q600 -639 648 -679Q696 -719 756 -750Q816 -780 877 -813Q897 -824 917 -836Q937 -848 959 -857Q970 -861 982 -867Q995 -873 1006 -881Q1016 -889 1023 -900Q1030 -910 1030 -924Q1030 -948 1011 -970Q992 -993 973 -1006H615Q583 -1006 563 -1026Q543 -1046 543 -1078H829Q829 -1109 818 -1136Q808 -1162 790 -1181Q771 -1200 744 -1211Q718 -1222 687 -1222L669 -1198L615 -1222L598 -1194L543 -1222V-1366Q543 -1398 563 -1418Q583 -1438 615 -1438V-1366H759Q759 -1396 778 -1417Q797 -1438 828 -1438H1332Q1332 -1407 1322 -1380Q1311 -1354 1292 -1335Q1274 -1316 1248 -1305Q1221 -1294 1190 -1294Q1225 -1266 1252 -1228Q1278 -1191 1296 -1148Q1314 -1106 1323 -1060Q1332 -1015 1332 -971Q1332 -926 1326 -878Q1319 -831 1302 -788Q1286 -745 1258 -708Q1230 -671 1188 -647L889 -475Q863 -460 848 -435Q834 -410 834 -380Q834 -358 842 -338Q851 -319 866 -304Q881 -290 900 -282Q920 -273 942 -273Q956 -273 968 -276Q980 -280 993 -286Q1032 -303 1069 -326Q1106 -348 1144 -368Q1240 -419 1333 -472Q1426 -524 1523 -574Q1591 -609 1665 -627Q1739 -645 1815 -645Z\"/><path fill=\"#FFFFFF\" d=\"M687 -1222V-1150L615 -1222ZM543 -1222H615V-1150Z\"/><path fill=\"#000000\" d=\"M865 -1366Q880 -1366 890 -1356Q901 -1345 901 -1330V-1258Q901 -1243 890 -1232Q880 -1222 865 -1222Q850 -1222 840 -1232Q829 -1243 829 -1258V-1330Q829 -1345 840 -1356Q850 -1366 865 -1366Z\"/><path fill=\"#FFB900\" d=\"M975 -1366Q975 -1413 991 -1452Q1007 -1492 1036 -1520Q1065 -1549 1104 -1565Q1144 -1581 1191 -1581H1335Q1334 -1557 1324 -1542Q1315 -1528 1300 -1521Q1286 -1514 1268 -1512Q1249 -1510 1230 -1510H1191Q1162 -1510 1148 -1500Q1135 -1489 1128 -1473Q1122 -1457 1119 -1438Q1116 -1419 1110 -1403Q1103 -1387 1090 -1376Q1076 -1366 1047 -1366Z\"/><path fill=\"#BAD80A\" d=\"M615 -412Q615 -361 628 -310Q641 -259 666 -214Q745 -72 903 -72H1190V0Q1127 34 1058 53Q989 72 917 72Q814 72 732 34Q649 -5 592 -70Q534 -136 503 -224Q472 -311 472 -409Q472 -498 494 -562Q515 -627 550 -674Q586 -721 631 -754Q676 -786 722 -810Q769 -835 814 -854Q859 -874 894 -895Q930 -916 952 -942Q973 -968 973 -1006H1118V-993Q1118 -955 1106 -922Q1094 -890 1074 -862Q1053 -835 1026 -812Q999 -788 969 -769Q948 -755 926 -746Q904 -737 881 -727Q822 -703 773 -678Q724 -652 689 -616Q654 -581 634 -532Q615 -483 615 -412ZM1622 0H1550L1622 -72ZM1047 287H975L1047 215ZM1837 0 1909 -72V0ZM1765 0H1693L1765 -72ZM1190 287H1118L1190 215ZM1334 287H1262L1334 215ZM903 215H831L903 144ZM759 215H687L759 144ZM615 215H543L615 144Z\"/></path>' },\n  { id:'dino', name:'小恐龙', vb:'210 -1915 2392 2392', svg:\n    '<path fill=\"#000000\" d=\"M1350 431 1374 359H1177L1159 431H647L755 -3Q689 -54 652 -129Q615 -204 615 -288V-1222H472Q427 -1222 388 -1239Q349 -1256 320 -1286Q290 -1315 273 -1354Q256 -1393 256 -1438V-1510Q256 -1584 284 -1650Q312 -1715 361 -1764Q410 -1812 476 -1840Q541 -1869 615 -1869H831Q905 -1869 970 -1840Q1036 -1812 1084 -1764Q1133 -1715 1162 -1650Q1190 -1584 1190 -1510V-791H1371Q1447 -791 1525 -776Q1603 -761 1675 -730Q1747 -699 1808 -652Q1870 -604 1914 -538L1915 -542Q1909 -566 1909 -591Q1909 -632 1924 -668Q1940 -705 1966 -732Q1993 -759 2029 -775Q2065 -791 2106 -791Q2123 -791 2140 -788Q2230 -771 2306 -724Q2382 -678 2438 -611Q2493 -544 2524 -460Q2556 -376 2556 -285Q2556 -195 2520 -116Q2485 -38 2424 20Q2363 77 2283 110Q2203 144 2115 144H1909V431Z\"/><path fill=\"#A0AEB2\" d=\"M2106 -647Q2113 -647 2116 -646Q2180 -633 2234 -600Q2289 -567 2328 -519Q2368 -471 2390 -412Q2412 -352 2412 -286Q2412 -225 2386 -168Q2359 -110 2311 -72Q2300 -63 2272 -58Q2244 -54 2212 -52Q2180 -50 2150 -50Q2120 -49 2106 -49Q2019 -49 1934 -53Q1848 -57 1761 -63L1729 0Q1741 48 1754 94Q1766 139 1766 188V287H1550L1586 179L1508 -52H1496Q1429 -52 1360 -54Q1292 -57 1226 -72L1083 144Q1083 144 1078 165Q1073 186 1066 212Q1060 237 1054 260Q1048 282 1047 287H831Q854 195 876 104Q899 14 922 -78L797 -200Q796 -203 793 -216Q790 -229 786 -246Q782 -264 777 -284Q772 -304 768 -320Q764 -337 762 -348Q759 -359 759 -360V-1150Q759 -1151 762 -1162Q764 -1174 768 -1192Q771 -1209 776 -1230Q780 -1250 784 -1268Q788 -1286 791 -1299Q794 -1312 795 -1316L759 -1366H472Q442 -1366 421 -1387Q400 -1408 400 -1438V-1510Q400 -1555 417 -1594Q434 -1633 463 -1662Q492 -1691 531 -1708Q570 -1725 615 -1725H831Q876 -1725 915 -1708Q954 -1691 984 -1662Q1013 -1633 1030 -1594Q1047 -1555 1047 -1510V-719Q1047 -690 1068 -668Q1089 -647 1118 -647Q1156 -647 1196 -648Q1235 -648 1276 -648Q1332 -648 1388 -645Q1444 -642 1498 -632Q1552 -622 1603 -603Q1654 -584 1700 -552Q1731 -530 1751 -510Q1771 -491 1786 -470Q1801 -449 1815 -426Q1829 -402 1849 -372Q1866 -346 1887 -318Q1908 -290 1934 -268Q1959 -245 1989 -230Q2019 -216 2054 -216Q2085 -216 2111 -228Q2137 -239 2156 -259Q2175 -279 2186 -306Q2196 -333 2196 -364Q2196 -403 2186 -430Q2175 -458 2159 -478Q2143 -498 2124 -512Q2106 -526 2090 -538Q2074 -551 2064 -563Q2053 -575 2053 -592Q2053 -614 2068 -630Q2083 -647 2106 -647Z\"/><path fill=\"#69797E\" d=\"M1478 0V215H1262L1298 108L1262 0L1266 -1Q1246 -3 1226 -6Q1207 -9 1187 -13L1226 -72V-151Q1256 -146 1286 -145Q1316 -144 1347 -144H1478L1526 0ZM1807 -155Q1859 -113 1923 -92Q1987 -72 2053 -72H2310Q2271 -39 2221 -20Q2171 0 2119 0H1729ZM922 -79Q881 -88 850 -111Q818 -134 797 -166Q776 -198 766 -236Q755 -275 755 -314Q755 -325 756 -337Q757 -349 759 -360Q792 -300 850 -262Q908 -224 975 -216ZM759 -1366H831L759 -1150ZM1505 -360Q1520 -360 1530 -350Q1541 -339 1541 -324Q1541 -309 1530 -298Q1520 -288 1505 -288Q1490 -288 1480 -298Q1469 -309 1469 -324Q1469 -339 1480 -350Q1490 -360 1505 -360ZM1649 -360Q1664 -360 1674 -350Q1685 -339 1685 -324Q1685 -309 1674 -298Q1664 -288 1649 -288Q1634 -288 1624 -298Q1613 -309 1613 -324Q1613 -339 1624 -350Q1634 -360 1649 -360ZM1505 -503Q1520 -503 1530 -492Q1541 -482 1541 -467Q1541 -453 1530 -442Q1519 -431 1505 -431Q1491 -431 1480 -442Q1469 -453 1469 -467Q1469 -482 1480 -492Q1490 -503 1505 -503Z\"/><path fill=\"#000000\" d=\"M651 -1653Q666 -1653 676 -1642Q687 -1632 687 -1617V-1546Q687 -1531 676 -1520Q666 -1510 651 -1510Q636 -1510 626 -1520Q615 -1531 615 -1546V-1617Q615 -1632 626 -1642Q636 -1653 651 -1653Z\"/></path>' }\n];\nconst PET_MAP = {};\nPET_KINDS.forEach(k => { PET_MAP[k.id] = k; });\nfunction petKindOf(id){ return PET_MAP[id] || PET_KINDS[0]; }\nfunction petSvg(id, size){\n  const k = petKindOf(id);\n  const s = size || 64;\n  return '<svg class=\"pet-svg\" viewBox=\"' + k.vb + '\" width=\"' + s + '\" height=\"' + s + '\" aria-hidden=\"true\">' + k.svg + '</svg>';\n}\nconst PET_PHRASES = {\n  feed: ['真好吃！谢谢你～', '谢谢你喂我！', '嘿嘿，吃饱啦！', '最喜欢你啦！', '美味！'],\n  sad: ['呜呜…我不开心', '陪我玩一会儿嘛…', '我有点难过…', '要加分才能哄好我…'],\n  sick: ['我生病了…快喂我…', '生命值掉光就会离开，快喂我', '咳咳…我需要食物'],\n  hungry: ['肚子好饿…', '快给我吃的嘛～', '我快饿扁了…']\n};\n\n\n/* ===== 宠物属性：不同动物好养程度不同 ===== */\nconst PET_ATTRS = {\n  cat:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},\n  dog:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},\n  rabbit:{ease:'hard', hungerDecay:1.22, hpDecay:1.18, intimacyGain:0.86},\n  hamster:{ease:'hard', hungerDecay:1.25, hpDecay:1.15, intimacyGain:0.85},\n  panda:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},\n  fox:{ease:'hard', hungerDecay:1.28, hpDecay:1.2, intimacyGain:0.82},\n  bear:{ease:'easy', hungerDecay:0.8, hpDecay:0.78, intimacyGain:1.12},\n  pig:{ease:'easy', hungerDecay:0.76, hpDecay:0.82, intimacyGain:1.15},\n  koala:{ease:'hard', hungerDecay:1.3, hpDecay:1.22, intimacyGain:0.84},\n  tiger:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},\n  lion:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},\n  monkey:{ease:'hard', hungerDecay:1.2, hpDecay:1.18, intimacyGain:0.88},\n  frog:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},\n  penguin:{ease:'easy', hungerDecay:0.8, hpDecay:0.8, intimacyGain:1.1},\n  chick:{ease:'easy', hungerDecay:0.78, hpDecay:0.82, intimacyGain:1.15},\n  owl:{ease:'hard', hungerDecay:1.24, hpDecay:1.2, intimacyGain:0.84},\n  cow:{ease:'easy', hungerDecay:0.8, hpDecay:0.78, intimacyGain:1.1},\n  sheep:{ease:'easy', hungerDecay:0.78, hpDecay:0.8, intimacyGain:1.12},\n  mouse:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},\n  whale:{ease:'easy', hungerDecay:0.78, hpDecay:0.76, intimacyGain:1.15},\n  octopus:{ease:'hard', hungerDecay:1.28, hpDecay:1.25, intimacyGain:0.82},\n  turtle:{ease:'easy', hungerDecay:0.75, hpDecay:0.75, intimacyGain:1.1},\n  bee:{ease:'hard', hungerDecay:1.25, hpDecay:1.22, intimacyGain:0.84},\n  butterfly:{ease:'hard', hungerDecay:1.3, hpDecay:1.26, intimacyGain:0.8},\n  fish:{ease:'easy', hungerDecay:0.8, hpDecay:0.76, intimacyGain:1.12},\n  snail:{ease:'easy', hungerDecay:0.76, hpDecay:0.78, intimacyGain:1.15},\n  crab:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},\n  unicorn:{ease:'hard', hungerDecay:1.26, hpDecay:1.22, intimacyGain:0.85},\n  dragon:{ease:'hard', hungerDecay:1.3, hpDecay:1.26, intimacyGain:0.82},\n  dino:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1}\n};\nconst PET_EASE_TEXT = { easy:'好养', normal:'一般', hard:'难养' };\nfunction petAttrOf(kind){\n  return PET_ATTRS[String(kind || '')] || PET_ATTRS.cat;\n}\nfunction petTraitText(kind){\n  const a = petAttrOf(kind);\n  const food = a.hungerDecay <= 0.85 ? '小' : a.hungerDecay >= 1.15 ? '大' : '中';\n  const body = a.hpDecay <= 0.85 ? '强' : a.hpDecay >= 1.15 ? '弱' : '中';\n  const bond = a.intimacyGain >= 1.1 ? '高' : a.intimacyGain <= 0.9 ? '低' : '中';\n  return { easeKey:a.ease, ease:PET_EASE_TEXT[a.ease] || '一般', food:food, body:body, bond:bond };\n}\n\n/* ===== 节假日 / 宠物有效时钟 ===== */\n/* 周末与老师在后台配置的节假日期间，宠物饥饿、生命、生病、死亡与玩具亲密全部暂停 */\nfunction normalizeHolidays(raw){\n  if(!Array.isArray(raw)) return [];\n  const re = /^\\d{4}-\\d{2}-\\d{2}$/;\n  const validDate = s => {\n    if(!re.test(s)) return false;\n    const d = new Date(s + 'T00:00:00Z');\n    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;\n  };\n  const out = [];\n  raw.slice(0, 80).forEach((h, i) => {\n    if(!h || typeof h !== 'object') return;\n    let start = String(h.start || '').slice(0, 10);\n    let end = String(h.end || start).slice(0, 10);\n    if(!validDate(start) || !validDate(end)) return;\n    if(end < start){ const tmp = start; start = end; end = tmp; }\n    const name = String(h.name || '假期').trim().slice(0, 20) || '假期';\n    out.push({ id: String(h.id || ('h' + (i + 1))).slice(0, 40), name: name, start: start, end: end });\n  });\n  out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));\n  return out;\n}\nfunction petHolidayList(){\n  return (typeof data !== 'undefined' && data && Array.isArray(data.holidays)) ? data.holidays : [];\n}\nfunction petDayKey(ms){\n  const d = new Date((Number(ms) || 0) + 8 * 3600 * 1000);\n  const p = v => String(v).padStart(2, '0');\n  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());\n}\nfunction petIsRestDay(ms, holidays){\n  const d = new Date((Number(ms) || 0) + 8 * 3600 * 1000);\n  const dow = d.getUTCDay();\n  if(dow === 0 || dow === 6) return true;\n  const key = petDayKey(ms);\n  const list = holidays || [];\n  for(let i = 0; i < list.length; i++){\n    const h = list[i];\n    if(h && key >= h.start && key <= h.end) return true;\n  }\n  return false;\n}\n/* 统计 [from, to) 内计入宠物成长的有效毫秒数（中国时区 UTC+8 的周末与节假日不算） */\nfunction petActiveMs(from, to, holidays){\n  from = Number(from) || 0; to = Number(to) || 0;\n  if(!(to > from)) return 0;\n  const shift = 8 * 3600 * 1000;\n  let cur = from, total = 0, guard = 0;\n  while(cur < to && guard++ < 20000){\n    const shifted = cur + shift;\n    const dayEnd = (Math.floor(shifted / 86400000) + 1) * 86400000 - shift;\n    const segEnd = Math.min(to, dayEnd);\n    if(segEnd <= cur){ cur = Math.max(cur + 1, dayEnd); continue; }\n    if(!petIsRestDay(cur, holidays)) total += segEnd - cur;\n    cur = segEnd;\n  }\n  return total;\n}\n/* 从真实时间 from 起，向后数 activeMs 有效毫秒，返回对应的真实时间戳 */\nfunction petAddActiveMs(from, activeMs, holidays){\n  let cur = Number(from) || 0;\n  let left = Math.max(0, Number(activeMs) || 0);\n  if(!(left > 0)) return cur;\n  const shift = 8 * 3600 * 1000;\n  let guard = 0;\n  while(left > 1e-6 && guard++ < 20000){\n    const shifted = cur + shift;\n    const dayEnd = (Math.floor(shifted / 86400000) + 1) * 86400000 - shift;\n    if(petIsRestDay(cur, holidays)){\n      cur = Math.max(cur + 1, dayEnd);\n      continue;\n    }\n    const avail = Math.max(0, dayEnd - cur);\n    if(avail <= 0){ cur = Math.max(cur + 1, dayEnd); continue; }\n    if(left <= avail) return cur + left;\n    left -= avail;\n    cur = dayEnd;\n  }\n  return cur;\n}\n\n/* ===== 宠物养成引擎（电脑端 / 云端 Worker / 手机端共用同一套规则） =====\n * 生命值 hp：生病后持续下降（每 hpMin 分钟掉 1 点，亲密越高掉得越慢，整条生命值约 33~133 有效小时耗尽）；\n *           生命值归零立即死亡（不再等待生病死亡倒计时）。\n * 饥饿值 hunger：喂食（加分）后 30 分钟（有效时间）开始下降；亲密值越高掉得越慢。\n * 亲密值 intimacy：加分 +(分值×2，最少 1，最多 20)；越高饥饿 / 生命掉得越慢；玩具每小时 +1。\n * 加分 = 喂食：所有存活的宠物都吃饱、心情变开心，生病也会痊愈；有食物槽时还会存粮。\n * 扣分 = 伤心：亲密下降；未喂食期间累计扣分满 10 分 → 生病。\n * 年龄：每只宠物记录出生时间 bornAt，按有效时间依次经历 幼年 → 成年 → 中年 → 老年 → 离世；\n *       图标随成长先变大，进入老年后逐渐变小；自然寿命 20 个有效天。\n * 死亡：生命值归零或自然寿终时立即死亡；死亡后可以直接重新领养（更换宠物后的 3 天购买冷却仍保留）。\n * 领养扣 15 积分，积分不够可以扣成负数。\n * 周末、周日与后台配置的节假日：以上计时全部暂停。\n */\nvar PET_ADOPT_COST = 15;\nvar PET_MAX = 100;\nvar PET_BUY_COOLDOWN = 3 * 24 * 3600 * 1000;\nvar PET_REPLACE_COST = 5;\nvar PET_ABANDON_COST = 2;\nvar PET_DAY_MS = 24 * 3600 * 1000;\nvar PET_STAGES = [\n  { id:'baby', name:'幼年', until: 2 * PET_DAY_MS, scaleFrom: 0.56, scaleTo: 0.72 },\n  { id:'adult', name:'成年', until: 7 * PET_DAY_MS, scaleFrom: 0.74, scaleTo: 0.86 },\n  { id:'middle', name:'中年', until: 13 * PET_DAY_MS, scaleFrom: 0.88, scaleTo: 1.00 },\n  { id:'old', name:'老年', until: 20 * PET_DAY_MS, scaleFrom: 1.00, scaleTo: 0.60 }\n];\nvar PET_LIFESPAN_MS = PET_STAGES[PET_STAGES.length - 1].until;\nvar PET_HUNGER_GRACE = 30 * 60 * 1000;\nvar PET_SAD_SICK_POINTS = 10;\nvar PET_ENHANCE_MAX = 30;\nvar PET_ENHANCE_STEP = 5;\nvar PET_TROUGH_CAP = 50;\nvar PET_TROUGH_PER_POINT = 5;\nvar PET_TROUGH_LOW = 25;\nvar PET_TROUGH_GOAL = 60;\nvar PET_TROUGH_RESTORE = 2;\nvar PET_TOY_PER_HOUR = 1;\nvar PET_ARMOR_FACTOR = 1.33;\nvar PET_SHOP_ITEMS = [\n  { id:'medicine', name:'强化药水', icon:'<svg class=\"shop-emoji\"><use href=\"#sm-medicine\"></use></svg>', price:4, desc:'治愈生病，生命 +30，强化 +5（最高 30）' },\n  { id:'armor', name:'盔甲', icon:'<svg class=\"shop-emoji\"><use href=\"#sm-armor\"></use></svg>', price:6, desc:'生命消耗 -25%，PK 战力 +15' },\n  { id:'toy', name:'玩具', icon:'<svg class=\"shop-emoji\"><use href=\"#sm-toy\"></use></svg>', price:4, desc:'每小时亲密 +1' },\n  { id:'trough', name:'食物槽', icon:'<svg class=\"shop-emoji\"><use href=\"#sm-trough\"></use></svg>', price:5, desc:'加分时存粮（每分 +5），饥饿低于 25 自动吃' }\n];\nvar PET_SHOP_MAP = {};\nPET_SHOP_ITEMS.forEach(it => { PET_SHOP_MAP[it.id] = it; });\n\nfunction petNum(v, d){\n  const n = Number(v);\n  return Number.isFinite(n) ? n : d;\n}\nfunction petClamp(v, a, b){ return Math.max(a, Math.min(b, v)); }\nfunction petRound1(v){ return Math.round(v * 10) / 10; }\nfunction petEquipOf(p){\n  const e = p && p.equip && typeof p.equip === 'object' ? p.equip : {};\n  return { armor: !!e.armor, toy: !!e.toy, trough: !!e.trough };\n}\nfunction petEquipText(p){\n  const parts = [];\n  if(p && p.enhance > 0) parts.push('强化 +' + p.enhance);\n  if(p && p.equip && p.equip.armor) parts.push('盔甲');\n  if(p && p.equip && p.equip.toy) parts.push('玩具');\n  if(p && p.equip && p.equip.trough) parts.push('食物槽 ' + Math.round(petNum(p.troughFood, 0)) + '/' + PET_TROUGH_CAP);\n  return parts.join(' · ');\n}\n\n/* 出生时间：旧数据没有 bornAt 时按 adoptedAt / lastTickAt 回退，避免升级后老宠物直接老死 */\nfunction petBornAt(p){\n  const b = petNum(p && p.bornAt, 0);\n  if(b > 0) return b;\n  const a = petNum(p && p.adoptedAt, 0);\n  const t = petNum(p && p.lastTickAt, 0);\n  return Math.max(0, Math.max(t, a) || a);\n}\n/* 年龄与成长阶段：按有效时间（周末 / 节假日暂停）推进，图标缩放先变大、老年后再变小 */\nfunction petAgeInfo(p, now){\n  const t = Number(now) || Date.now();\n  const bornAt = petBornAt(p);\n  const ageMs = bornAt > 0 ? Math.max(0, petActiveMs(bornAt, t, petHolidayList())) : 0;\n  let idx = PET_STAGES.length - 1;\n  for(let i = 0; i < PET_STAGES.length; i++){\n    if(ageMs < PET_STAGES[i].until){ idx = i; break; }\n  }\n  const stage = PET_STAGES[idx];\n  const prevUntil = idx > 0 ? PET_STAGES[idx - 1].until : 0;\n  const span = Math.max(1, stage.until - prevUntil);\n  const progress = Math.max(0, Math.min(1, (ageMs - prevUntil) / span));\n  const rawScale = stage.scaleFrom + (stage.scaleTo - stage.scaleFrom) * progress;\n  const dead = !!(p && p.dead);\n  return {\n    stage: stage.id, name: stage.name, index: idx,\n    bornAt: bornAt, ageMs: ageMs, progress: progress,\n    remainMs: Math.max(0, stage.until - ageMs),\n    toNextMs: Math.max(0, stage.until - ageMs),\n    toDeathMs: Math.max(0, PET_LIFESPAN_MS - ageMs),\n    scale: dead ? Math.max(0.5, Math.min(rawScale, 0.6)) : rawScale,\n    dead: dead\n  };\n}\nfunction petStageName(p, now){ return petAgeInfo(p, now).name; }\nfunction petIconScale(p, now){ return petAgeInfo(p, now).scale; }\nfunction petIconSize(p, base, now){\n  const b = Number(base) || 24;\n  return Math.max(10, Math.round(b * petIconScale(p, now)));\n}\nfunction petSvgFor(p, base, now){\n  return petSvg(p && p.kind, petIconSize(p, base, now === undefined ? nowMs() : now));\n}\nfunction petBirthText(p){\n  const ms = petBornAt(p);\n  if(!(ms > 0)) return '未知';\n  const d = new Date(ms + 8 * 3600 * 1000);\n  const p2 = n => (n < 10 ? '0' : '') + n;\n  return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());\n}\nfunction petFormatAge(ms){\n  const totalMin = Math.max(0, Math.floor((Number(ms) || 0) / 60000));\n  if(totalMin < 1) return '不到 1 分钟';\n  const d = Math.floor(totalMin / 1440);\n  const h = Math.floor((totalMin % 1440) / 60);\n  const m = totalMin % 60;\n  if(d > 0) return d + ' 天 ' + h + ' 小时';\n  if(h > 0) return h + ' 小时 ' + m + ' 分钟';\n  return m + ' 分钟';\n}\nfunction petAgeLineHTML(p, now){\n  const age = petAgeInfo(p, now);\n  const birth = petBirthText(p);\n  if(p && p.dead) return '<div class=\"pet-age-line\">出生 ' + esc(birth) + ' · ' + esc(age.name) + ' · 已离开</div>';\n  const nextName = age.index < PET_STAGES.length - 1 ? PET_STAGES[age.index + 1].name : '自然离世';\n  return '<div class=\"pet-age-line\">出生 ' + esc(birth) + ' · <b>' + esc(age.name) + '</b> · 已出生 ' + esc(petFormatAge(age.ageMs)) + ' · 距' + esc(nextName) + ' ' + esc(petFormatAge(age.toNextMs)) + '</div>';\n}\n\nfunction normalizePet(p){\n  if(!p || typeof p !== 'object') return null;\n  const adoptedAt = petNum(p.adoptedAt, 0) || 0;\n  return {\n    id: String(p.id || ('p' + adoptedAt)),\n    kind: String(p.kind || 'cat'),\n    name: String(p.name || '').slice(0, 12),\n    adoptedAt: adoptedAt,\n    bornAt: petNum(p.bornAt, 0),\n    lastFedAt: petNum(p.lastFedAt, adoptedAt) || adoptedAt,\n    lastPetAt: petNum(p.lastPetAt, 0),\n    lastTickAt: petNum(p.lastTickAt, adoptedAt) || adoptedAt,\n    hp: petClamp(petRound1(petNum(p.hp, 100)), 0, 100),\n    hunger: petClamp(petRound1(petNum(p.hunger, 100)), 0, 100),\n    intimacy: petClamp(petRound1(petNum(p.intimacy, 0)), 0, 100),\n    mood: (p.mood === 'sad') ? 'sad' : 'happy',\n    sadPoints: petNum(p.sadPoints, 0),\n    sick: !!p.sick,\n    sickAt: petNum(p.sickAt, 0),\n    dead: !!p.dead,\n    deadAt: petNum(p.deadAt, 0),\n    enhance: petClamp(Math.floor(petNum(p.enhance, 0)), 0, PET_ENHANCE_MAX),\n    equip: petEquipOf(p),\n    troughFood: petClamp(Math.round(petNum(p.troughFood, 0)), 0, PET_TROUGH_CAP),\n    toyClock: Math.max(0, petNum(p.toyClock, 0))\n  };\n}\nfunction normalizePets(arr){\n  return Array.isArray(arr) ? arr.map(normalizePet).filter(Boolean) : [];\n}\n\n/* 纯函数：按有效经过时间推进一只宠物的饥饿 / 生命 / 生病 / 年龄 / 死亡（不修改原对象） */\nfunction evolvePet(p, now){\n  const q = normalizePet(p);\n  if(!q) return null;\n  /* 旧数据没有 bornAt：按已同步的 lastTickAt / adoptedAt 作为成长起点，不会直接按很久以前领养时间老死 */\n  if(!(petNum(q.bornAt, 0) > 0)) q.bornAt = Math.max(petNum(q.lastTickAt, 0), petNum(q.adoptedAt, 0)) || now;\n  if(q.dead) return q;\n  /* 生命值已经为 0 的宠物直接死亡，不等待任何倒计时 */\n  if(petNum(q.hp, 100) <= 0){\n    q.dead = true;\n    q.deadAt = petNum(q.deadAt, 0) || petNum(q.sickAt, 0) || petNum(q.lastTickAt, 0) || now;\n    q.hp = 0; q.sick = false; q.sickAt = 0;\n    return q;\n  }\n  const holidays = petHolidayList();\n  /* 寿终时刻先算出，但不提前返回：先模拟饥饿/生病/生命值，最后与 20 个有效天的自然寿终取更早的时间，\n     避免长期离线生病的宠物把死亡时间误记为寿终时刻（生命值先归零就是那时死亡）。 */\n  const ageActive = petActiveMs(q.bornAt, now, holidays);\n  const oldAgeDeathAt = ageActive >= PET_LIFESPAN_MS - 1e-6 ? (petAddActiveMs(q.bornAt, PET_LIFESPAN_MS, holidays) || now) : 0;\n  const t = Math.max(petNum(q.lastTickAt, 0), petNum(q.adoptedAt, 0));\n  if(!(now > t)){\n    if(oldAgeDeathAt){\n      q.dead = true; q.deadAt = oldAgeDeathAt; q.hp = 0; q.sick = false; q.sickAt = 0;\n    }\n    return q;\n  }\n  const A = petActiveMs(t, now, holidays);\n  if(A <= 1e-6){\n    q.lastTickAt = now;\n    if(oldAgeDeathAt){\n      q.dead = true; q.deadAt = oldAgeDeathAt; q.hp = 0; q.sick = false; q.sickAt = 0;\n    }\n    return q;\n  }\n  const intimacy = petClamp(petNum(q.intimacy, 0), 0, 100);\n  const petAttr = petAttrOf(q.kind);\n  const hungMin = (6 + 18 * intimacy / 100) / petAttr.hungerDecay;\n  const hpMin = ((20 + 60 * intimacy / 100) / petAttr.hpDecay) * ((q.equip && q.equip.armor) ? PET_ARMOR_FACTOR : 1);\n  const lastFed = Math.min(t, petNum(q.lastFedAt, t) || t);\n  const activeSinceFedAtTick = petActiveMs(lastFed, t, holidays);\n  const graceLeft = Math.max(0, PET_HUNGER_GRACE - activeSinceFedAtTick);\n  const decayActive = Math.max(0, A - graceLeft);\n\n  let hunger = petClamp(petNum(q.hunger, 0), 0, 100);\n  let hp = petClamp(petNum(q.hp, 100), 0, 100);\n  let sick = !!q.sick;\n  let sickAt = petNum(q.sickAt, 0);\n  let troughFood = petClamp(Math.round(petNum(q.troughFood, 0)), 0, PET_TROUGH_CAP);\n  let toyClock = Math.max(0, petNum(q.toyClock, 0));\n  let intimacyOut = intimacy;\n\n  /* 玩具：按有效时间累计，满 1 小时加 1 点亲密 */\n  if(q.equip && q.equip.toy){\n    const prog = toyClock + A;\n    const gainHours = Math.floor(prog / 3600000);\n    if(gainHours > 0) intimacyOut = Math.min(100, petRound1(intimacyOut + gainHours * PET_TOY_PER_HOUR));\n    toyClock = prog % 3600000;\n  }else{\n    toyClock = 0;\n  }\n\n  /* 食物槽：进入新 tick 时如果饥饿已经很低，先自动吃粮 */\n  if(q.equip && q.equip.trough && troughFood > 0 && hunger <= PET_TROUGH_LOW + 1e-9){\n    const needUnits = Math.max(1, Math.ceil((PET_TROUGH_GOAL - hunger) / PET_TROUGH_RESTORE));\n    const eat = Math.min(troughFood, needUnits);\n    if(eat > 0){\n      troughFood -= eat;\n      hunger = Math.min(100, hunger + eat * PET_TROUGH_RESTORE);\n    }\n  }\n  let zeroReached = hunger <= 0;\n  let zeroReal = 0;\n  let hpZeroReal = 0;\n  const hpAtStart = hp;\n  if(zeroReached){\n    zeroReal = t;\n  }else if(decayActive > 0){\n    const foodRate = 1 / (hungMin * 60000);\n    let rem = decayActive;\n    let simPos = 0;\n    let guard = 0;\n    while(rem > 1e-6 && hunger > 1e-9 && guard++ < 2000){\n      const canTrough = !!(q.equip && q.equip.trough && troughFood > 0);\n      if(canTrough && hunger <= PET_TROUGH_LOW + 1e-9){\n        const needUnits = Math.max(1, Math.ceil((PET_TROUGH_GOAL - hunger) / PET_TROUGH_RESTORE));\n        const eat = Math.min(troughFood, needUnits);\n        if(eat > 0){\n          troughFood -= eat;\n          hunger = Math.min(100, hunger + eat * PET_TROUGH_RESTORE);\n          continue;\n        }\n      }\n      const target = (canTrough && hunger > PET_TROUGH_LOW) ? PET_TROUGH_LOW : 0;\n      const tNeed = (hunger - target) / foodRate;\n      if(rem < tNeed - 1e-9){\n        hunger = Math.max(0, hunger - rem * foodRate);\n        simPos += rem;\n        rem = 0;\n        if(hunger <= 1e-9){ hunger = 0; zeroReached = true; zeroReal = petAddActiveMs(t, graceLeft + simPos, holidays) || now; }\n        break;\n      }\n      hunger = target;\n      rem = Math.max(0, rem - tNeed);\n      simPos += tNeed;\n      if(target <= 0){\n        hunger = 0;\n        zeroReached = true;\n        zeroReal = petAddActiveMs(t, graceLeft + simPos, holidays) || now;\n        break;\n      }\n      /* 到达食物槽阈值：下一轮循环自动吃粮；若刚好没剩余时间，等下一次 tick 再吃 */\n    }\n    if(hunger <= 1e-9 && !zeroReached){\n      zeroReached = true;\n      zeroReal = petAddActiveMs(t, graceLeft + simPos, holidays) || now;\n    }\n  }\n\n  if(zeroReached && !sick){ sick = true; sickAt = zeroReal || t; }\n  /* 生病（饥饿归零或扣分满 10 分）后生命值持续下降，不再按生病时长单独判死 */\n  if(sick && hp > 0){\n    const hpFrom = Math.max(t, Math.min(now, sickAt || t));\n    if(now > hpFrom){\n      const hpActive = petActiveMs(hpFrom, now, holidays);\n      if(hpActive > 0){\n        const hpRate = 1 / (hpMin * 60000);\n        hp = Math.max(0, hp - hpActive * hpRate);\n        if(hp <= 0){\n          hpZeroReal = petAddActiveMs(hpFrom, hpAtStart * hpMin * 60000, holidays) || now;\n        }\n      }\n    }\n  }\n  let deadAtOut = 0;\n  if(hp <= 0){\n    deadAtOut = hpZeroReal || (sick ? (sickAt || t) : now) || now;\n  }\n  /* 自然寿终：满 20 个有效天时生命值归零并立即死亡（如果生命值更早归零，取更早的时间） */\n  if(oldAgeDeathAt){\n    if(!deadAtOut || oldAgeDeathAt < deadAtOut) deadAtOut = oldAgeDeathAt;\n  }\n  if(deadAtOut > 0){\n    q.dead = true;\n    q.deadAt = deadAtOut;\n    hp = 0; sick = false;\n  }\n  q.hunger = petRound1(petClamp(hunger, 0, 100));\n  q.hp = petRound1(petClamp(hp, 0, 100));\n  q.sick = sick;\n  q.sickAt = sick ? sickAt : 0;\n  q.intimacy = petRound1(petClamp(intimacyOut, 0, 100));\n  q.troughFood = troughFood;\n  q.toyClock = toyClock;\n  q.lastTickAt = now;\n  return q;\n}\n\n/* 加分 = 喂食：所有存活宠物都吃饱、开心、病愈；有食物槽的宠物还会存粮 */\nfunction feedPets(stu, delta, now){\n  const list = normalizePets(stu.pets);\n  const d = Math.max(0, Number(delta) || 0);\n  stu.pets = list.map(p => {\n    const q = evolvePet(p, now);\n    if(q.dead) return q;\n    if(q.equip && q.equip.trough && q.troughFood < PET_TROUGH_CAP){\n      const add = Math.max(1, Math.round(d * PET_TROUGH_PER_POINT));\n      q.troughFood = Math.min(PET_TROUGH_CAP, q.troughFood + add);\n    }\n    q.hunger = Math.min(100, petRound1(q.hunger + 10 + Math.min(30, d * 2)));\n    q.hp = Math.min(100, petRound1(q.hp + Math.max(2, Math.min(20, d))));\n    q.intimacy = Math.min(100, petRound1(q.intimacy + Math.max(1, Math.min(20, d * 2)) * petAttrOf(q.kind).intimacyGain));\n    if(q.mood !== 'happy' || q.sick) q.mood = 'happy';\n    q.sadPoints = 0;\n    q.sick = false; q.sickAt = 0;\n    q.lastFedAt = now;\n    return q;\n  });\n  return stu.pets;\n}\n\n/* 扣分 = 伤心：亲密下降；未喂食期间累计扣分满 10 分就会生病 */\nfunction saddenPets(stu, delta, now){\n  const list = normalizePets(stu.pets);\n  const d = Math.abs(Number(delta) || 0);\n  stu.pets = list.map(p => {\n    const q = evolvePet(p, now);\n    if(q.dead) return q;\n    q.mood = 'sad';\n    q.sadPoints = petNum(q.sadPoints, 0) + d;\n    q.intimacy = Math.max(0, petRound1(q.intimacy - Math.min(10, 1 + d)));\n    if(q.sadPoints >= PET_SAD_SICK_POINTS && !q.sick){ q.sick = true; q.sickAt = now; }\n    return q;\n  });\n  return stu.pets;\n}\n\n/* 冷却：生老病死的宠物可以直接重新领养；花 5 积分更换宠物后 3 天内不能再买宠物 */\nfunction petAdoptBlock(stu, now){\n  const buyUntil = petNum(stu && stu.petBuyBlockUntil, 0);\n  if(now < buyUntil) return { blocked:true, reason:'buy', until:buyUntil, remainMs:buyUntil - now };\n  return { blocked:false, reason:'', until:0, remainMs:0 };\n}\nfunction petFormatRemain(ms){\n  const totalMin = Math.max(1, Math.ceil(ms / 60000));\n  const d = Math.floor(totalMin / 1440);\n  const h = Math.floor((totalMin % 1440) / 60);\n  const m = totalMin % 60;\n  if(d > 0) return d + ' 天 ' + h + ' 小时';\n  if(h > 0) return h + ' 小时 ' + m + ' 分钟';\n  return m + ' 分钟';\n}\n\n/* 每位学生只有第一次领养免费；之后即使宠物离世或被舍弃，再领养都要按价格扣分 */\nfunction petAdoptCountOf(stu){\n  const list = normalizePets(stu && stu.pets);\n  return Math.max(Math.floor(petNum(stu && stu.petAdoptCount, 0)), list.length > 0 ? 1 : 0);\n}\nfunction petFirstFreeUsed(stu){ return petAdoptCountOf(stu) > 0; }\n\n/* 领养：扣 15 分（不够扣成负数）；更换宠物后的购买冷却中拒绝 */\nfunction adoptPetForStudent(stu, kind, now, makeId, cost){\n  const block = petAdoptBlock(stu, now);\n  if(block.blocked) return { ok:false, error:'更换宠物后要过 3 天才能再买宠物（还剩 ' + petFormatRemain(block.remainMs) + '）' };\n  const list = normalizePets(stu.pets);\n  const fallback = (typeof cost === 'number' && isFinite(cost)) ? Math.max(0, Math.round(cost)) : PET_ADOPT_COST;\n  const prevCount = petAdoptCountOf(stu);\n  const firstFree = prevCount === 0;\n  const price = firstFree ? 0 : fallback;\n  const pet = normalizePet({\n    id:'p' + now.toString(36) + (makeId ? makeId() : Math.random().toString(36).slice(2, 7)),\n    kind:String(kind || 'cat'),\n    name:'',\n    adoptedAt:now, bornAt:now, lastFedAt:now, lastPetAt:0, lastTickAt:now,\n    hp:100, hunger:100, intimacy:0, mood:'happy', sadPoints:0,\n    sick:false, sickAt:0, dead:false, deadAt:0\n  });\n  stu.pets = list.concat([pet]);\n  stu.petAdoptCount = prevCount + 1;\n  stu.score = petRound1(petNum(stu.score, 0) - price);\n  return { ok:true, pet:pet, cost:price, free:firstFree };\n}\n\n/* 花 5 积分更换已有宠物，之后 3 天内不能买宠物 */\nfunction petReplaceForStudent(stu, petId, newKind, now){\n  const list = normalizePets(stu.pets);\n  const target = list.find(p => String(p.id) === String(petId));\n  if(!target) return { ok:false, error:'没有找到这只宠物' };\n  if(target.dead) return { ok:false, error:'这只宠物已经离开了' };\n  const kind = String(newKind || '');\n  if(!PET_ATTRS[kind]) return { ok:false, error:'宠物种类不正确' };\n  if(kind === target.kind) return { ok:false, error:'已经是这种宠物' };\n  const oldKind = target.kind;\n  target.kind = kind;\n  stu.pets = list;\n  stu.score = petRound1(petNum(stu.score, 0) - PET_REPLACE_COST);\n  stu.petBuyBlockUntil = Math.max(petNum(stu.petBuyBlockUntil, 0), now + PET_BUY_COOLDOWN);\n  return { ok:true, pet:target, oldKind:oldKind, cost:PET_REPLACE_COST, blockUntil:stu.petBuyBlockUntil };\n}\n\n/* 花 2 积分舍弃已有宠物：移除宠物，保留历史领养次数（之后领养不再免费） */\nfunction petAbandonForStudent(stu, petId, now, classZoo){\n  const list = normalizePets(stu.pets);\n  const idx = list.findIndex(p => String(p.id) === String(petId));\n  if(idx < 0) return { ok:false, error:'没有找到这只宠物' };\n  const target = list[idx];\n  if(target.dead) return { ok:false, error:'这只宠物已经离开了' };\n  const oldKind = target.kind;\n  const hadCount = petAdoptCountOf(stu);\n  list.splice(idx, 1);\n  stu.petAdoptCount = Math.max(1, hadCount);\n  stu.pets = list;\n  stu.score = petRound1(petNum(stu.score, 0) - PET_ABANDON_COST);\n  if(classZoo && Array.isArray(classZoo.items)){\n    classZoo.items = classZoo.items.filter(it => !(it && String(it.ownerId) === String(stu.id) && String(it.petId) === String(petId)));\n  }\n  return { ok:true, pet:target, oldKind:oldKind, cost:PET_ABANDON_COST };\n}\n\n/* 宠物商店：用学生积分兑换道具 */\nfunction petShopBuy(stu, petId, itemId, now){\n  const item = PET_SHOP_MAP[String(itemId || '')];\n  if(!item) return { ok:false, error:'道具不存在' };\n  const list = normalizePets(stu.pets);\n  const idx = list.findIndex(p => String(p.id) === String(petId));\n  if(idx < 0) return { ok:false, error:'没有找到这只宠物' };\n  const q = evolvePet(list[idx], now);\n  if(q.dead) return { ok:false, error:'这只宠物已经离开了' };\n  if(petNum(stu.score, 0) < item.price) return { ok:false, error:'积分不足，需要 ' + item.price + ' 分' };\n  if(item.id === 'medicine'){\n    if(q.enhance >= PET_ENHANCE_MAX && q.hp >= 100 && !q.sick) return { ok:false, error:'强化已满，生命也满了' };\n    q.enhance = Math.min(PET_ENHANCE_MAX, q.enhance + PET_ENHANCE_STEP);\n    q.hp = Math.min(100, petRound1(q.hp + 30));\n    q.sick = false; q.sickAt = 0;\n    if(q.mood === 'sad') q.mood = 'happy';\n  }else if(item.id === 'armor'){\n    if(q.equip.armor) return { ok:false, error:'已经装备盔甲' };\n    q.equip.armor = true;\n  }else if(item.id === 'toy'){\n    if(q.equip.toy) return { ok:false, error:'已经有玩具了' };\n    q.equip.toy = true;\n    q.toyClock = 0;\n  }else if(item.id === 'trough'){\n    if(q.equip.trough) return { ok:false, error:'已经有食物槽了' };\n    q.equip.trough = true;\n    q.troughFood = petClamp(Math.round(petNum(q.troughFood, 0)), 0, PET_TROUGH_CAP);\n  }\n  list[idx] = q;\n  stu.pets = list;\n  stu.score = petRound1(petNum(stu.score, 0) - item.price);\n  return { ok:true, pet:q, cost:item.price, item:item };\n}\n\n/* 宠物 PK：按属性、强化、盔甲、亲密与状态算战力，强的一方胜率高，弱的一方仍有 10% 机会 */\nfunction petPkScore(p){\n  if(!p || p.dead) return 0;\n  const tr = petTraitText(p.kind);\n  let score = (tr.body === '强' ? 30 : tr.body === '弱' ? 10 : 20)\n    + (tr.food === '小' ? 20 : tr.food === '大' ? 10 : 15)\n    + (tr.bond === '高' ? 20 : tr.bond === '低' ? 10 : 15);\n  score += petClamp(petNum(p.enhance, 0), 0, PET_ENHANCE_MAX) * 0.6;\n  if(p.equip && p.equip.armor) score += 15;\n  score += petClamp(petNum(p.intimacy, 0), 0, 100) * 0.1;\n  score += petClamp(petNum(p.hp, 0), 0, 100) * 0.05;\n  score += petClamp(petNum(p.hunger, 0), 0, 100) * 0.02;\n  return Math.round(score * 10) / 10;\n}\nfunction petPkCalc(a, b, rng){\n  const sa = petPkScore(a), sb = petPkScore(b);\n  let pa = 1 / (1 + Math.pow(10, (sb - sa) / 18));\n  pa = Math.round(petClamp(pa, 0.1, 0.9) * 1000) / 1000;\n  const r = (typeof rng === 'function' ? rng() : Math.random());\n  return { scoreA: sa, scoreB: sb, probA: pa, probB: Math.round((1 - pa) * 1000) / 1000, winner: (r < pa) ? 'a' : 'b', roll: r };\n}\n\n/* ===== 动物园（电脑端 / 云端 Worker / 手机端共用规则，2.18.0） =====\n * 宠物可送进全班共用的动物园；每分钟有 1 位人机游客参观并积攒金币进度。\n * 普通同学：每 3 小时（180 分钟）1 枚金币（每分钟 1/180 枚）。\n * 班级积分前 N 名（默认 6，0 表示不限制）：宠物也能送进动物园，但收益较慢，\n * 每 7 小时（420 分钟）1 枚金币（每分钟 1/420 枚）。\n * 小数进度用 1260 份进度单位记录（180 与 420 的最小公倍数）：\n * 普通每分钟 +7 单位，较慢每分钟 +3 单位；名次变化时已有进度保留。\n */\nconst ZOO_NORMAL_PERIOD_MS = 3 * 60 * 60 * 1000;\nconst ZOO_SLOW_PERIOD_MS = 7 * 60 * 60 * 1000;\nconst ZOO_COIN_PERIOD_MS = ZOO_NORMAL_PERIOD_MS;\nconst ZOO_MINUTE_MS = 60 * 1000;\nconst ZOO_MINUTES_PER_COIN = ZOO_NORMAL_PERIOD_MS / ZOO_MINUTE_MS;\nconst ZOO_SLOW_MINUTES_PER_COIN = ZOO_SLOW_PERIOD_MS / ZOO_MINUTE_MS;\nconst ZOO_PROGRESS_UNITS = 1260;\nconst ZOO_UNITS_PER_MINUTE = ZOO_PROGRESS_UNITS / ZOO_MINUTES_PER_COIN;\nconst ZOO_SLOW_UNITS_PER_MINUTE = ZOO_PROGRESS_UNITS / ZOO_SLOW_MINUTES_PER_COIN;\nconst ZOO_VISITOR_PER_MINUTE = 1;\nconst ZOO_COIN_MAX = 999999;\nfunction zooKeyOf(ownerId, petId){ return String(ownerId) + '|' + String(petId); }\nfunction normalizeZooTopLimit(v){\n  const n = Math.round(Number(v));\n  return Number.isFinite(n) && n >= 0 ? Math.min(999, n) : 6;\n}\n/* 与排行榜一致的排序：积分高的在前，同分按姓名（再按学号）排，保证“前 N 名”和排行榜一致 */\nfunction zooRankedStudents(students){\n  return (Array.isArray(students) ? students : []).slice().sort((a, b) => {\n    const ds = petNum(b && b.score, 0) - petNum(a && a.score, 0);\n    if(ds) return ds;\n    const nc = String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'zh-Hans-CN');\n    if(nc) return nc;\n    return String((a && a.id) == null ? '' : a.id).localeCompare(String((b && b.id) == null ? '' : b.id));\n  });\n}\n/* 前 N 名学生名次表：ownerId -> { slow:true, rank, limit, name } */\nfunction zooTopRankMap(students, limit){\n  const lim = normalizeZooTopLimit(limit);\n  const map = Object.create(null);\n  if(lim <= 0) return map;\n  const list = zooRankedStudents(students);\n  list.slice(0, Math.min(lim, list.length)).forEach((s, idx) => {\n    map[String(s.id)] = { slow:true, rank:idx + 1, limit:lim, name:String((s && s.name) || '该同学') };\n  });\n  return map;\n}\nfunction zooRankInfo(students, ownerId, limit){\n  const lim = normalizeZooTopLimit(limit);\n  if(lim <= 0) return { slow:false, rank:0, limit:0, name:'' };\n  const map = zooTopRankMap(students, lim);\n  const hit = map[String(ownerId)];\n  if(hit) return hit;\n  const list = zooRankedStudents(students);\n  const idx = list.findIndex(s => String(s.id) === String(ownerId));\n  return {\n    slow:false,\n    rank: idx >= 0 ? idx + 1 : 0,\n    limit: lim,\n    name: idx >= 0 ? String((list[idx] && list[idx].name) || '该同学') : ''\n  };\n}\nfunction zooIsSlowOwner(students, ownerId, topLimit){\n  return !!zooRankInfo(students, ownerId, topLimit).slow;\n}\nfunction zooSlowTip(info){\n  if(!info || !info.slow) return '';\n  return '班级积分前 ' + info.limit + ' 名（' + info.name + ' 目前第 ' + info.rank + ' 名）的宠物可以进动物园，但收益较慢：每 7 小时 1 枚金币（普通为每 3 小时 1 枚）';\n}\nfunction zooRateLabel(slow){ return slow ? '收益较慢 · 每 7 小时 1 枚金币' : '普通收益 · 每 3 小时 1 枚金币'; }\n/* 进度单位（0–1259）：优先读取新字段 coinUnits，旧数据按原 180 分钟制 coinMin 无损换算 */\nfunction zooUnitsOf(it){\n  if(it && it.coinUnits !== undefined && it.coinUnits !== null && it.coinUnits !== ''){\n    const u = Number(it.coinUnits);\n    if(Number.isFinite(u)) return ((Math.floor(u) % ZOO_PROGRESS_UNITS) + ZOO_PROGRESS_UNITS) % ZOO_PROGRESS_UNITS;\n  }\n  const cm = Math.max(0, Math.floor(petNum(it && it.coinMin, 0)));\n  return ((cm * ZOO_UNITS_PER_MINUTE) % ZOO_PROGRESS_UNITS + ZOO_PROGRESS_UNITS) % ZOO_PROGRESS_UNITS;\n}\nfunction emptyZoo(){ return { items: [] }; }\nfunction normalizeZoo(raw){\n  const z = emptyZoo();\n  const src = raw && typeof raw === 'object' ? raw : {};\n  const arr = Array.isArray(src.items) ? src.items : (Array.isArray(src) ? src : []);\n  const seen = new Set();\n  arr.forEach(it => {\n    if(!it || typeof it !== 'object') return;\n    const ownerId = String(it.ownerId == null ? '' : it.ownerId).trim();\n    const petId = String(it.petId == null ? '' : it.petId).trim();\n    if(!ownerId || !petId) return;\n    const key = zooKeyOf(ownerId, petId);\n    if(seen.has(key)) return;\n    seen.add(key);\n    const since = Math.max(0, Math.floor(petNum(it.since, 0)));\n    const lastTickAt = Math.max(since, Math.floor(petNum(it.lastTickAt, since) || since));\n    const coins = Math.max(0, Math.floor(petNum(it.coins, 0)));\n    const coinUnits = zooUnitsOf(it);\n    const coinMin = Math.floor(coinUnits / ZOO_UNITS_PER_MINUTE);\n    const visits = Math.max(0, Math.floor(petNum(it.visits, 0)));\n    z.items.push({ ownerId: ownerId, petId: petId, since: since, lastTickAt: lastTickAt, coins: coins, coinMin: coinMin, coinUnits: coinUnits, visits: visits });\n  });\n  return z;\n}\nfunction zooFindStudent(students, ownerId){\n  return (Array.isArray(students) ? students : []).find(s => String(s.id) === String(ownerId)) || null;\n}\nfunction zooPetEntry(students, ownerId, petId, now){\n  const owner = zooFindStudent(students, ownerId);\n  if(!owner) return null;\n  const t = now === undefined || now === null ? Date.now() : now;\n  const pet = normalizePets(owner.pets).map(p => evolvePet(p, t)).find(p => String(p.id) === String(petId));\n  if(!pet || pet.dead) return null;\n  return { owner: owner, pet: pet };\n}\nfunction zooPrune(zoo, students, now){\n  if(!zoo || typeof zoo !== 'object') return false;\n  if(!Array.isArray(zoo.items)) zoo.items = [];\n  const before = zoo.items.length;\n  zoo.items = zoo.items.filter(it => {\n    if(!it || !zooKeyOf(it.ownerId, it.petId)) return false;\n    return !!zooPetEntry(students, it.ownerId, it.petId, now);\n  });\n  let changed = zoo.items.length !== before;\n  zoo.items.forEach(it => {\n    if(!(Number(it.lastTickAt) > 0)){\n      it.lastTickAt = Math.max(0, petNum(it.since, 0)) || (now || Date.now());\n      changed = true;\n    }\n  });\n  return changed;\n}\nfunction zooTickOne(it, now, slow){\n  if(!it || typeof it !== 'object') return false;\n  if(!(Number(it.lastTickAt) > 0)) it.lastTickAt = Math.max(0, petNum(it.since, 0)) || now;\n  const elapsed = now - Number(it.lastTickAt || 0);\n  if(!(elapsed >= ZOO_MINUTE_MS)) return false;\n  const n = Math.floor(elapsed / ZOO_MINUTE_MS);\n  if(n <= 0) return false;\n  const curCoins = Math.max(0, Math.floor(petNum(it.coins, 0)));\n  const curUnits = zooUnitsOf(it);\n  const rate = slow ? ZOO_SLOW_UNITS_PER_MINUTE : ZOO_UNITS_PER_MINUTE;\n  const totalUnits = curUnits + n * rate;\n  const add = Math.floor(totalUnits / ZOO_PROGRESS_UNITS);\n  it.coins = Math.min(ZOO_COIN_MAX, curCoins + add);\n  it.coinUnits = totalUnits % ZOO_PROGRESS_UNITS;\n  it.coinMin = Math.floor(it.coinUnits / ZOO_UNITS_PER_MINUTE);\n  it.visits = Math.min(999999999, Math.max(0, Math.floor(petNum(it.visits, 0))) + n * ZOO_VISITOR_PER_MINUTE);\n  it.lastTickAt = Number(it.lastTickAt || 0) + n * ZOO_MINUTE_MS;\n  return true;\n}\nfunction zooTickAll(zoo, students, now, rng, topLimit){\n  if(!zoo || typeof zoo !== 'object') return false;\n  const z = normalizeZoo(zoo);\n  zoo.items = z.items;\n  let changed = zooPrune(zoo, students, now);\n  const topMap = zooTopRankMap(students, topLimit);\n  zoo.items.forEach(it => {\n    const slow = !!topMap[String(it.ownerId)];\n    if(zooTickOne(it, now, slow)) changed = true;\n  });\n  return changed;\n}\nfunction zooRemainingMs(it, now, slow){\n  const t = now || Date.now();\n  const last = Number(it && it.lastTickAt) > 0 ? Number(it && it.lastTickAt) : (Number(it && it.since) || t);\n  const units = zooUnitsOf(it);\n  const need = Math.max(1, ZOO_PROGRESS_UNITS - units);\n  const rate = slow ? ZOO_SLOW_UNITS_PER_MINUTE : ZOO_UNITS_PER_MINUTE;\n  const mins = Math.ceil(need / rate);\n  const elapsed = Math.max(0, t - last);\n  const fracMs = elapsed % ZOO_MINUTE_MS;\n  return Math.max(0, mins * ZOO_MINUTE_MS - fracMs);\n}\nfunction zooWholeCoins(it){ return Math.max(0, Math.floor(petNum(it && it.coins, 0))); }\nfunction zooCoinTotal(it){\n  const whole = zooWholeCoins(it);\n  return whole + zooUnitsOf(it) / ZOO_PROGRESS_UNITS;\n}\nfunction zooCoinValueText(v){\n  const n = Math.max(0, Number(v) || 0);\n  if(Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));\n  return n.toFixed(3).replace(/0+$/, '').replace(/\\.$/, '');\n}\nfunction zooCoinText(it){ return zooCoinValueText(zooCoinTotal(it)); }\nfunction zooVisibleItems(zoo, students, now, topLimit){\n  const z = normalizeZoo(zoo);\n  zooTickAll(z, students, now || Date.now(), null, topLimit);\n  return z.items.filter(it => !!zooPetEntry(students, it.ownerId, it.petId, now));\n}\nfunction zooView(zoo, students, now, topLimit){\n  return { items: zooVisibleItems(zoo, students, now || Date.now(), topLimit) };\n}\nfunction zooIsInZoo(zoo, ownerId, petId){\n  const z = normalizeZoo(zoo);\n  const key = zooKeyOf(ownerId, petId);\n  return z.items.some(it => zooKeyOf(it.ownerId, it.petId) === key);\n}\nfunction zooPlacePet(zoo, students, ownerId, petId, now, topLimit){\n  if(!zoo || typeof zoo !== 'object') return { ok:false, error:'动物园不存在' };\n  const t = now || Date.now();\n  zooTickAll(zoo, students, t, null, topLimit);\n  const entry = zooPetEntry(students, ownerId, petId, t);\n  if(!entry) return { ok:false, error:'没有找到这只存活的宠物' };\n  const key = zooKeyOf(ownerId, petId);\n  if(zoo.items.some(it => zooKeyOf(it.ownerId, it.petId) === key)) return { ok:true, already:true, msg:'这只宠物已经在动物园里了' };\n  const info = zooRankInfo(students, ownerId, topLimit);\n  zoo.items.push({ ownerId:String(ownerId), petId:String(petId), since:t, lastTickAt:t, coins:0, coinMin:0, coinUnits:0, visits:0 });\n  return {\n    ok:true,\n    slow: !!info.slow,\n    rank: info.rank || 0,\n    limit: info.limit || 0,\n    msg: info.slow ? '已把宠物送进动物园（前 ' + info.limit + ' 名收益较慢：每 7 小时 1 枚金币）' : '已把宠物送进动物园'\n  };\n}\nfunction zooRemovePet(zoo, students, ownerId, petId){\n  if(!zoo || typeof zoo !== 'object') return { ok:false, error:'动物园不存在' };\n  const z = normalizeZoo(zoo);\n  const key = zooKeyOf(ownerId, petId);\n  const before = z.items.length;\n  z.items = z.items.filter(it => zooKeyOf(it.ownerId, it.petId) !== key);\n  zoo.items = z.items;\n  if(before === z.items.length) return { ok:true, msg:'宠物不在动物园里' };\n  return { ok:true, msg:'已把宠物接回' };\n}\nfunction zooExchangeable(it){\n  return !!it && Number.isInteger(Number(it.coins)) && Number(it.coins) >= 1;\n}\n/* 兑换：清洗到当前时间，按整金币兑换（1 金币 = 1 积分），不足 1 金币的进度保留。 */\nfunction zooExchangeForStudent(zoo, students, ownerId, petId, now, topLimit){\n  if(!zoo || typeof zoo !== 'object') return { ok:false, error:'动物园不存在' };\n  const t = now || Date.now();\n  zooTickAll(zoo, students, t, null, topLimit);\n  const key = zooKeyOf(ownerId, petId);\n  const it = zoo.items.find(x => zooKeyOf(x.ownerId, x.petId) === key);\n  if(!it) return { ok:false, error:'宠物不在动物园里' };\n  const entry = zooPetEntry(students, ownerId, petId, t);\n  if(!entry) return { ok:false, error:'这只宠物已经离开了' };\n  const coins = Math.floor(petNum(it.coins, 0));\n  if(!zooExchangeable(it) || coins < 1) return { ok:false, error:'金币还没攒满 1 枚，暂时不能兑换' };\n  it.coins = 0;\n  entry.owner.score = petRound1(petNum(entry.owner.score, 0) + coins);\n  feedPets(entry.owner, coins, t);\n  return { ok:true, coins:coins, owner:entry.owner, pet:entry.pet, msg:'已兑换 ' + coins + ' 积分到 ' + entry.owner.name + ' 的账上' };\n}\n\n/* 状态：dead / sick / hungry / sad / happy */\nfunction petStatusOf(p){\n  if(p.dead) return 'dead';\n  if(p.sick) return 'sick';\n  if(p.hunger <= 0) return 'hungry';\n  if(p.mood === 'sad') return 'sad';\n  return 'happy';\n}\nfunction petBubbleText(p, scene, rand){\n  const r = rand || Math.random;\n  const list = PET_PHRASES[scene] || PET_PHRASES.feed;\n  return list[Math.floor(r() * list.length) % list.length];\n}\n\nfunction $(id){ return document.getElementById(id); }\nfunction esc(v){ return String(v == null ? '' : v).replace(/[&<>\"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',\"'\":'&#39;'}[c])); }\nfunction toast(msg){\n  const el = $('toast'); el.textContent = msg; el.classList.add('show');\n  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2200);\n}\nfunction fmt(n){ const v = Math.round((Number(n)||0)*10)/10; return (v>0?'+':'') + v; }\nfunction scoreText(n){ const v = Math.round((Number(n)||0)*10)/10; return String(v); }\nfunction scoreCls(n){ return n>0?'pos':n<0?'neg':'zero'; }\nfunction newRid(){ return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2,8); }\n\nasync function api(path, opts = {}){\n  const headers = Object.assign({'Content-Type':'application/json'}, opts.headers || {});\n  if(token) headers.Authorization = 'Bearer ' + token;\n  let reqPath = path;\n  const reqOpts = Object.assign({}, opts, {headers});\n  if(activeClassId && (path === '/api/state' || path.startsWith('/api/state?')) && !/[?&]classId=/.test(path)){\n    reqPath += (path.includes('?') ? '&' : '?') + 'classId=' + encodeURIComponent(activeClassId);\n  }\n  if(activeClassId && typeof reqOpts.body === 'string' && (path === '/api/op' || path === '/api/roster' || path === '/api/sync-upload')){\n    try{\n      const obj = JSON.parse(reqOpts.body);\n      if(obj && typeof obj === 'object' && !Array.isArray(obj) && !obj.classId){\n        obj.classId = activeClassId;\n        reqOpts.body = JSON.stringify(obj);\n      }\n    }catch(e){}\n  }\n  const res = await fetch(API + reqPath, reqOpts);\n  let body = null;\n  try{ body = await res.json(); }catch(e){}\n  if(res.status === 401 && token){ logout(true); }\n  if(!body || body.ok === false){\n    const err = new Error((body && body.error) || ('网络错误 ' + res.status));\n    err.status = res.status;\n    if(body){ err.body = body; }\n    throw err;\n  }\n  return body;\n}\n\n/* ================= 多班级（手机网页版） ================= */\nfunction currentClassMetaM(){\n  return classes.find(c => String(c.id) === String(activeClassId)) || null;\n}\nfunction updateClassHeaderM(){\n  const cur = currentClassMetaM();\n  const t = (data && data.className) || (cur && cur.name) || '班级积分大师';\n  const el = $('className'); if(el) el.textContent = t;\n}\nasync function refreshClasses(){\n  const body = await api('/api/classes');\n  classes = Array.isArray(body.classes) ? body.classes : [];\n  if(!activeClassId || !classes.some(c => String(c.id) === String(activeClassId))){\n    const prefer = classes.find(c => String(c.id) === String(body.activeClassId)) || classes[0];\n    activeClassId = prefer ? String(prefer.id) : 'default';\n  }\n  try{ localStorage.setItem('csm_class', activeClassId); }catch(e){}\n  updateClassHeaderM();\n  if($('sheet').classList.contains('show') && $('sheet').dataset.kind === 'classes') renderClassesSheetM();\n  return body;\n}\nfunction classRowHTMLM(c){\n  const active = String(c.id) === String(activeClassId);\n  return '<div class=\"class-row-m' + (active ? ' active' : '') + '\">'\n    + '<div class=\"class-info-m\"><b>' + esc(c.name) + '</b><span>' + Number(c.studentCount || 0) + ' 名学生</span></div>'\n    + '<div class=\"class-btns-m\">'\n    + (active ? '<span class=\"class-cur-m\">当前</span>' : '<button onclick=\"switchClassM(\\'' + esc(String(c.id)) + '\\')\">切换</button>')\n    + '<button onclick=\"renameClassM(\\'' + esc(String(c.id)) + '\\')\">重命名</button>'\n    + '<button class=\"danger\" onclick=\"deleteClassM(\\'' + esc(String(c.id)) + '\\')\"' + (classes.length <= 1 ? ' disabled' : '') + '>删除</button>'\n    + '</div></div>';\n}\nfunction renderClassesSheetM(){\n  const list = classes.slice().sort((a,b) => (Number(a.createdAt)||0) - (Number(b.createdAt)||0));\n  $('sheetBody').innerHTML = '<div class=\"class-list-m\">' + list.map(classRowHTMLM).join('') + '</div>'\n    + '<div class=\"class-create-m\"><input id=\"newClassNameM\" maxlength=\"20\" placeholder=\"新班级名称\"><button onclick=\"createClassM()\">新建班级</button></div>';\n}\nasync function createClassM(){\n  if(classBusy) return;\n  const inp = $('newClassNameM');\n  const name = String(inp ? inp.value : '').trim();\n  if(!name){ toast('请输入班级名称'); return; }\n  if(name.length > 20){ toast('班级名称最多 20 个字'); return; }\n  classBusy = true; busy = true;\n  try{\n    const body = await api('/api/classes', { method:'POST', body: JSON.stringify({ action:'create', name:name }) });\n    classes = body.classes || classes;\n    const created = body.class || classes.find(c => c.name === name && !c.studentCount);\n    if(created){\n      activeClassId = String(created.id);\n      try{ localStorage.setItem('csm_class', activeClassId); }catch(e){}\n    }\n    lastVersion = -1; data = null; multiModeM = false; multiSelectedM = new Set();\n    closeSheet();\n    await loadState(true);\n    renderAll();\n    toast('已新建班级「' + name + '」');\n  }catch(err){\n    toast(err.message);\n  }finally{ classBusy = false; busy = false; }\n}\nasync function switchClassM(id){\n  if(classBusy) return;\n  id = String(id || '');\n  if(!id || id === String(activeClassId)){ closeSheet(); return; }\n  const target = classes.find(c => String(c.id) === id);\n  classBusy = true; busy = true;\n  try{\n    activeClassId = id;\n    try{ localStorage.setItem('csm_class', activeClassId); }catch(e){}\n    lastVersion = -1; data = null; multiModeM = false; multiSelectedM = new Set();\n    closeSheet();\n    await loadState(true);\n    renderAll();\n    toast('已切换到「' + ((target && target.name) || '班级') + '」');\n  }catch(err){\n    toast(err.message);\n    await refreshClasses().catch(() => {});\n  }finally{ classBusy = false; busy = false; }\n}\nasync function renameClassM(id){\n  id = String(id || '');\n  const c = classes.find(x => String(x.id) === id);\n  if(!c) return;\n  const input = prompt('班级名称', c.name);\n  if(input === null) return;\n  const name = String(input).trim();\n  if(!name){ toast('请输入班级名称'); return; }\n  if(name.length > 20){ toast('班级名称最多 20 个字'); return; }\n  if(name === c.name) return;\n  classBusy = true; busy = true;\n  try{\n    const body = await api('/api/classes', { method:'POST', body: JSON.stringify({ action:'rename', id:id, name:name }) });\n    classes = body.classes || classes;\n    if(id === String(activeClassId)){ if(data) data.className = name; updateClassHeaderM(); }\n    if($('sheet').classList.contains('show') && $('sheet').dataset.kind === 'classes') renderClassesSheetM();\n    toast('已重命名为「' + name + '」');\n  }catch(err){\n    toast(err.message);\n  }finally{ classBusy = false; busy = false; }\n}\nasync function deleteClassM(id){\n  id = String(id || '');\n  const c = classes.find(x => String(x.id) === id);\n  if(!c || classBusy) return;\n  if(classes.length <= 1){ toast('至少保留一个班级'); return; }\n  if(!confirm('确定删除班级「' + c.name + '」吗？该班级的学生、积分、宠物和动物园数据都会删除。')) return;\n  classBusy = true; busy = true;\n  try{\n    const body = await api('/api/classes', { method:'POST', body: JSON.stringify({ action:'delete', id:id }) });\n    classes = body.classes || [];\n    if(id === String(activeClassId)){\n      const next = classes.find(x => String(x.id) === String(body.activeClassId)) || classes[0];\n      activeClassId = next ? String(next.id) : 'default';\n      try{ localStorage.setItem('csm_class', activeClassId); }catch(e){}\n      lastVersion = -1; data = null; multiModeM = false; multiSelectedM = new Set();\n      closeSheet();\n      await loadState(true);\n      renderAll();\n    }else if($('sheet').classList.contains('show') && $('sheet').dataset.kind === 'classes'){\n      renderClassesSheetM();\n    }\n    toast('已删除班级「' + c.name + '」');\n  }catch(err){\n    toast(err.message);\n  }finally{ classBusy = false; busy = false; }\n}\n\nfunction switchAuth(mode){\n  authMode = mode;\n  $('tabLogin').classList.toggle('on', mode === 'login');\n  $('tabRegister').classList.toggle('on', mode === 'register');\n  $('authBtn').textContent = mode === 'login' ? '登录' : '注册并登录';\n}\n\nasync function submitAuth(){\n  const name = $('authName').value.trim();\n  const password = $('authPass').value;\n  if(!name){ toast('请输入老师姓名'); return; }\n  if(password.length < 6){ toast('密码至少 6 位'); return; }\n  const btn = $('authBtn'); btn.disabled = true;\n  try{\n    const body = await api('/api/' + (authMode === 'login' ? 'login' : 'register'), {\n      method:'POST', body: JSON.stringify({name, password})\n    });\n    token = body.token; localStorage.setItem('csm_token', token);\n    me = {name: body.name, role: body.role, isAdmin: !!body.isAdmin};\n    if(body.first) toast('已注册并成为管理员');\n    await enterApp();\n  }catch(err){\n    toast(err.message);\n  }finally{ btn.disabled = false; }\n}\n\nfunction openProjectHomeM(){ try{ window.open('https://github.com/114514gph/class-score-master','_blank','noopener'); }catch(e){} }\nfunction logout(silent){\n  token = ''; localStorage.removeItem('csm_token'); localStorage.removeItem('csm_me'); me = null; data = null; classes = [];\n  if(pollTimer) clearInterval(pollTimer); pollTimer = null;\n  $('app').classList.add('hide'); $('auth').classList.remove('hide');\n  if(!silent) toast('已退出登录');\n}\n\nasync function enterApp(){\n  $('auth').classList.add('hide'); $('app').classList.remove('hide');\n  try{ await refreshClasses(); }catch(e){ if(!activeClassId) activeClassId = 'default'; }\n  lastVersion = -1;\n  await loadState(true);\n  if(pollTimer) clearInterval(pollTimer);\n  pollTimer = setInterval(() => { if(!busy && !classBusy) loadState(false).catch(() => {}); }, 5000);\n}\n\nasync function loadState(first){\n  const reqClass = activeClassId;\n  const body = await api('/api/state');\n  if(reqClass && String(activeClassId) !== String(reqClass)) return;\n  if(body && body.classId && activeClassId && String(body.classId) !== String(activeClassId)) return;\n  if(busy && !first && !classBusy) return;\n  me = body.me || me;\n  applyState(body);\n  if(first) renderAll();\n}\n\nlet lastVersion = -1;\nfunction applyState(body){\n  if(!body || !Array.isArray(body.students)) return;\n  if(body.classId && activeClassId && String(body.classId) !== String(activeClassId)) return;\n  if(typeof body.version === 'number' && body.version < lastVersion) return;\n  body.zoo = normalizeZoo(body.zoo);\n  body.holidays = normalizeHolidays(body.holidays);\n  body.zooTopLimit = normalizeZooTopLimit(body.zooTopLimit);\n  body.pureMode = !!(body && body.pureMode);\n  data = body;\n  applyPureModeM();\n  if(body.classId && !classes.some(c => String(c.id) === String(body.classId))){\n    classes.push({ id:String(body.classId), name:body.className || '默认班级', createdAt:Date.now(), updatedAt:body.updatedAt||0, studentCount:(body.students||[]).length });\n  }\n  if(typeof body.serverTime === 'number') clockSkew = body.serverTime - Date.now();\n  if(body.version !== lastVersion || !$('studentList').children.length){\n    lastVersion = body.version;\n    renderAll();\n  }\n  $('userName').textContent = (me && me.name) || '老师';\n  const cur = currentClassMetaM();\n  $('className').textContent = body.className || (cur && cur.name) || '班级积分大师';\n  $('syncDot').classList.remove('off');\n  $('syncText').textContent = '已同步 · ' + new Date().toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'});\n  if($('sheet').classList.contains('show')){\n    const sk = $('sheet').dataset.kind;\n    if(sk === 'zoo' || sk === 'pets') renderSheet();\n  }\n}\n\nlet pureModeMState = null;\nfunction applyPureModeM(){\n  const on = !!(data && data.pureMode);\n  document.body.classList.toggle('pure-mode', on);\n  const changed = pureModeMState !== null && pureModeMState !== on;\n  pureModeMState = on;\n  if(on && $('sheet') && $('sheet').classList.contains('show')){\n    const sk = $('sheet').dataset.kind;\n    if(sk === 'zoo' || sk === 'petshop' || sk === 'petpk') closeSheet();\n  }\n  if(changed && $('petDetailDialog') && $('petDetailDialog').classList.contains('show') && petDetailM){\n    openPetDetailM(petDetailM.sid, petDetailM.petId);\n  }\n}\nasync function togglePureModeM(){\n  if(busy) return;\n  const next = !(data && data.pureMode);\n  busy = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({ type:'pureMode', pureMode: next }) });\n    applyState(Object.assign(body, { me }));\n    if($('sheet').classList.contains('show')) renderSheet();\n    toast(next ? '已开启纯净模式：已隐藏宠物商店、动物园和宠物PK' : '已关闭纯净模式：已恢复宠物商店、动物园和宠物PK');\n  }catch(err){\n    toast(err.message);\n  }finally{ busy = false; }\n}\n\nlet multiModeM = false;\nlet multiSelectedM = new Set();\nfunction toggleMultiM(force){\n  multiModeM = (typeof force === 'boolean') ? force : !multiModeM;\n  if(!multiModeM) multiSelectedM = new Set();\n  if($('multiBarM')) $('multiBarM').classList.toggle('show', multiModeM);\n  if($('multiToggleM')) $('multiToggleM').textContent = multiModeM ? '结束多选' : '多选';\n  renderAll();\n}\nfunction toggleStuM(id){\n  if(!multiModeM) return;\n  id = String(id);\n  if(multiSelectedM.has(id)) multiSelectedM.delete(id); else multiSelectedM.add(id);\n  renderAll();\n}\nfunction multiSelectAllM(){\n  const list = (data && data.students) || [];\n  const allOn = list.length > 0 && list.every(s => multiSelectedM.has(String(s.id)));\n  multiSelectedM = allOn ? new Set() : new Set(list.map(s => String(s.id)));\n  renderAll();\n}\nasync function batchScoreM(sign){\n  if(busy) return;\n  if(!multiSelectedM.size){ toast('请先选择学生'); return; }\n  const raw = parseFloat($('multiScoreM') ? $('multiScoreM').value : '');\n  if(!isFinite(raw) || raw <= 0){ toast('请输入大于 0 的分数'); return; }\n  const delta = Math.round(sign * Math.abs(raw) * 10) / 10;\n  const ids = [...multiSelectedM];\n  busy = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({\n      type:'batchScore', rid:newRid(), time:Date.now(), ids, delta, item: delta > 0 ? '批量加分' : '批量扣分'\n    }) });\n    applyState(Object.assign(body, { me }));\n    multiSelectedM = new Set();\n    toggleMultiM(false);\n    toast('已为 ' + ids.length + ' 名学生' + (delta > 0 ? '加' : '扣') + ' ' + Math.abs(delta) + ' 分');\n  }catch(err){\n    toast(err.message);\n  }finally{ busy = false; }\n}\nfunction renderAll(){\n  if(!data) return;\n  const list = data.students || [];\n  const total = list.reduce((a,s) => a + (Number(s.score)||0), 0);\n  $('statCount').textContent = list.length;\n  $('statTotal').textContent = Math.round(total*10)/10;\n  $('statAvg').textContent = list.length ? Math.round(total/list.length*10)/10 : 0;\n  $('emptyTip').classList.toggle('hide', list.length > 0);\n  const tNow = nowMs();\n  $('studentList').innerHTML = list.map(s => {\n    const initial = s.initial && /^[A-Z]$/.test(s.initial) ? s.initial : '#';\n    const aliveP = normalizePets(s.pets).map(p => evolvePet(p, tNow)).filter(p => !p.dead);\n    const pbase = aliveP.length <= 1 ? 22 : 20;\n    const petInline = aliveP.length ? '<span class=\"pet-inlines\" title=\"' + aliveP.length + ' 只宠物\">' + aliveP.map(p => '<span class=\"pet-inline\" style=\"width:' + pbase + 'px;height:' + pbase + 'px\">' + petSvgFor(p, pbase, tNow) + '</span>').join('') + '</span>' : '';\n    const sel = multiModeM && multiSelectedM.has(String(s.id));\n    if(multiModeM){\n      return '<div class=\"stu' + (sel ? ' sel' : '') + '\" onclick=\"toggleStuM(\\'' + esc(String(s.id)) + '\\')\">'\n        + '<span class=\"mcheck\">' + (sel ? '<svg class=\"mi\"><use href=\"#mi-check\"></use></svg>' : '') + '</span>'\n        + mobileAvatarHTML(s)\n        + '<div class=\"stu-info\"><b><span class=\"stu-nm\">' + esc(s.name) + '</span>' + (s.nickname ? '<i class=\"nick-tag\">' + esc(s.nickname) + '</i>' : '') + petInline + '</b><span>' + initial + ' · ' + (s.score>0?'表现不错':s.score<0?'需要加油':'等待表现') + '</span></div>'\n        + '<div class=\"score ' + scoreCls(s.score) + '\">' + scoreText(s.score) + '</div>'\n        + '</div>';\n    }\n    return '<div class=\"stu\" data-sid=\"' + esc(String(s.id)) + '\">'\n      + mobileAvatarHTML(s)\n      + '<div class=\"stu-info\"><b><span class=\"stu-nm\">' + esc(s.name) + '</span>' + (s.nickname ? '<i class=\"nick-tag\">' + esc(s.nickname) + '</i>' : '') + petInline + '</b><span>' + initial + ' · ' + (s.score>0?'表现不错':s.score<0?'需要加油':'等待表现') + '</span></div>'\n      + '<div class=\"score ' + scoreCls(s.score) + '\">' + scoreText(s.score) + '</div>'\n      + '<div class=\"ops\"><button class=\"op-add\" onclick=\"addScore(this.closest(\\'.stu\\').dataset.sid,1)\">+</button>'\n      + '<button class=\"op-sub\" onclick=\"addScore(this.closest(\\'.stu\\').dataset.sid,-1)\">−</button></div>'\n      + '</div>';\n  }).join('');\n  if($('multiCountM')) $('multiCountM').textContent = multiSelectedM.size;\n  if($('sheet').classList.contains('show')) renderSheet();\n}\n\nconst AVATAR_COLORS = [\n  {bg:'#F3E8FF',fg:'#7C3AED'},{bg:'#FEF3C7',fg:'#B45309'},{bg:'#DCFCE7',fg:'#15803D'},\n  {bg:'#E0F2FE',fg:'#0369A1'},{bg:'#FCE7F3',fg:'#BE185D'},{bg:'#EDE9FE',fg:'#5B21B6'}\n];\nfunction avatarColor(name){\n  let h = 0; for(const ch of String(name||'')) h = (h*31 + ch.charCodeAt(0)) >>> 0;\n  return AVATAR_COLORS[h % AVATAR_COLORS.length];\n}\nfunction textColorHex(hex){\n  const h = String(hex || '').replace('#','');\n  if(h.length !== 6) return '#ffffff';\n  const r = parseInt(h.slice(0,2),16), g = parseInt(h.slice(2,4),16), b = parseInt(h.slice(4,6),16);\n  return (0.299*r + 0.587*g + 0.114*b) > 150 ? '#2b2b2b' : '#ffffff';\n}\nfunction mobileAvatarHTML(s){\n  if(s.avatar && s.avatar.type === 'image' && s.avatar.src){\n    return '<div class=\"avatar\"><img src=\"' + esc(s.avatar.src) + '\" alt=\"\"></div>';\n  }\n  let bg, fg;\n  if(s.avatar && s.avatar.type === 'color' && s.avatar.color){\n    bg = s.avatar.color; fg = textColorHex(bg);\n  }else{\n    const c = avatarColor(s.name); bg = c.bg; fg = c.fg;\n  }\n  return '<div class=\"avatar\" style=\"background:' + bg + ';color:' + fg + '\">' + esc(String(s.name||'?').slice(0,1)) + '</div>';\n}\n\nasync function addScore(id, delta){\n  if(busy) return;\n  const s = (data.students||[]).find(x => String(x.id) === String(id));\n  if(!s) return;\n  busy = true;\n  const rid = newRid();\n  const now = Date.now();\n  try{\n    const body = await api('/api/op', {method:'POST', body: JSON.stringify({\n      type:'score', rid, time:now, studentId:id, name:s.name,\n      item: delta > 0 ? '课堂表现' : '扣分', delta, initial:s.initial || '#'\n    })});\n    applyState(Object.assign(body, {me}));\n  }catch(err){\n    toast(err.message);\n  }finally{ busy = false; }\n}\n\nfunction shopCost(){\n  const sh = (data && data.shop) || {};\n  const fix = (v, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 ? n : d; };\n  return { avatar: fix(sh.avatar, 25), name: fix(sh.name, 20), pet: fix(sh.pet, 15) };\n}\nconst SHOP_SWATCHES = ['#6d28d9','#0e7490','#0f7b4f','#b45309','#b42318','#be185d','#7c3aed','#0f766e','#4d7c0f','#c2410c','#475467','#9333ea'];\nfunction shopItemName(kind){ return kind === 'avatar' ? '换头像' : '换昵称'; }\nfunction shopOpen(kind, id){\n  const s = (data.students||[]).find(x => String(x.id) === String(id));\n  if(!s) return;\n  const cost = shopCost()[kind];\n  if((Number(s.score)||0) < cost){ toast('「' + s.name + '」积分不足，需要 ' + cost + ' 分'); return; }\n  shopState = { kind, id:s.id, cost, draft: kind === 'avatar' ? (s.avatar ? JSON.parse(JSON.stringify(s.avatar)) : null) : null };\n  renderShopDialog();\n  $('shopDialog').classList.add('show');\n}\nfunction renderShopDialog(){\n  if(!shopState) return;\n  const s = (data.students||[]).find(x => String(x.id) === String(shopState.id));\n  if(!s){ closeShopDialog(); return; }\n  const isAvatar = shopState.kind === 'avatar';\n  $('shopDlgTitle').textContent = '积分商店 · ' + shopItemName(shopState.kind);\n  $('shopDlgDesc').textContent = (isAvatar ? '给 ' + s.name + ' 换一张头像，保存后立即生效。' : '给 ' + s.name + ' 换一个新昵称，保存后立即生效。');\n  $('shopDlgOk').textContent = '扣 ' + shopState.cost + ' 分兑换';\n  if(isAvatar){\n    const draftColor = shopState.draft && shopState.draft.type === 'color' ? shopState.draft.color : '';\n    $('shopDlgBody').innerHTML = '<div class=\"shop-preview\">' + mobileAvatarHTML({ ...s, avatar: shopState.draft }) + '</div>'\n      + '<div class=\"swatches\">' + SHOP_SWATCHES.map(c => '<button class=\"swatch ' + (String(draftColor).toLowerCase() === c.toLowerCase() ? 'on' : '') + '\" style=\"background:' + c + '\" onclick=\"setShopColor(\\'' + c + '\\')\"></button>').join('') + '</div>'\n      + '<label class=\"shop-upload\">上传图片<input type=\"file\" accept=\"image/*\" hidden onchange=\"handleShopFile(this)\"></label>'\n      + '<div class=\"shop-balance\">当前 ' + scoreText(s.score) + ' 分，本次扣除 ' + shopState.cost + ' 分，兑换后剩余 ' + (Math.round(((Number(s.score)||0) - shopState.cost) * 10) / 10) + ' 分。</div>';\n  }else{\n    $('shopDlgBody').innerHTML = '<div class=\"field\"><label>新昵称</label><input id=\"shopNameInput\" maxlength=\"20\" value=\"' + esc(s.nickname || '') + '\"></div>'\n      + '<div class=\"shop-balance\">当前 ' + scoreText(s.score) + ' 分，本次扣除 ' + shopState.cost + ' 分，兑换后剩余 ' + (Math.round(((Number(s.score)||0) - shopState.cost) * 10) / 10) + ' 分。</div>';\n    setTimeout(() => { const el = $('shopNameInput'); if(el){ el.focus(); el.select(); } }, 80);\n  }\n}\nfunction setShopColor(c){\n  if(!shopState) return;\n  shopState.draft = { type:'color', color:c };\n  renderShopDialog();\n}\nfunction handleShopFile(input){\n  const f = input.files && input.files[0];\n  if(!f) return;\n  if(f.size > 12 * 1024 * 1024){ toast('图片超过 12MB，请选择更小的图片'); input.value = ''; return; }\n  const reader = new FileReader();\n  reader.onload = ev => {\n    const img = new Image();\n    img.onload = () => {\n      const size = 160;\n      const canvas = document.createElement('canvas');\n      canvas.width = size; canvas.height = size;\n      const ctx = canvas.getContext('2d');\n      ctx.fillStyle = '#ffffff';\n      ctx.fillRect(0,0,size,size);\n      const scale = Math.max(size / img.width, size / img.height);\n      const w = img.width * scale, h = img.height * scale;\n      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);\n      if(!shopState) return;\n      shopState.draft = { type:'image', src: canvas.toDataURL('image/jpeg', 0.86) };\n      renderShopDialog();\n      toast('头像已载入，点确认兑换生效');\n    };\n    img.onerror = () => toast('图片读取失败，请更换图片');\n    img.src = ev.target.result;\n  };\n  reader.readAsDataURL(f);\n  input.value = '';\n}\nasync function saveShopPrice(){\n  const avEl = $('setShopAvatar'), nmEl = $('setShopName'), petEl = $('setShopPet');\n  if(!avEl || !nmEl) return;\n  const av = Number(avEl.value), nm = Number(nmEl.value), pet = Number(petEl ? petEl.value : 15);\n  const pure = !!(data && data.pureMode);\n  let zl = normalizeZooTopLimit(data && data.zooTopLimit);\n  if(!pure){\n    const zlEl = $('setZooTopLimit');\n    const zlText = String(zlEl ? zlEl.value : zl).trim();\n    zl = Number(zlText);\n    if(!Number.isInteger(av) || av < 0 || av > 999){ toast('换头像积分需为 0–999 的整数'); return; }\n    if(!Number.isInteger(nm) || nm < 0 || nm > 999){ toast('换昵称积分需为 0–999 的整数'); return; }\n    if(!Number.isInteger(pet) || pet < 0 || pet > 999){ toast('领养宠物积分需为 0–999 的整数'); return; }\n    if(zlText === '' || !Number.isInteger(zl) || zl < 0 || zl > 999){ toast('动物园收益较慢前 N 名需为 0–999 的整数（0 表示不限制）'); return; }\n  }else{\n    if(!Number.isInteger(av) || av < 0 || av > 999){ toast('换头像积分需为 0–999 的整数'); return; }\n    if(!Number.isInteger(nm) || nm < 0 || nm > 999){ toast('换昵称积分需为 0–999 的整数'); return; }\n    if(!Number.isInteger(pet) || pet < 0 || pet > 999){ toast('领养宠物积分需为 0–999 的整数'); return; }\n  }\n  const btn = $('setShopSave');\n  if(btn) btn.disabled = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({ type:'shopPrice', avatar:av, name:nm, pet:pet, zooTopLimit:zl }) });\n    applyState(Object.assign(body, { me }));\n    toast('设置已保存');\n  }catch(err){\n    toast(err.message);\n  }finally{\n    if(btn) btn.disabled = false;\n  }\n}\n\nfunction closeShopDialog(){\n  $('shopDialog').classList.remove('show');\n  shopState = null;\n}\nasync function confirmShop(){\n  if(!shopState) return;\n  const s = (data.students||[]).find(x => String(x.id) === String(shopState.id));\n  if(!s){ closeShopDialog(); return; }\n  const kind = shopState.kind, cost = shopState.cost;\n  if((Number(s.score)||0) < cost){ toast('积分不足，需要 ' + cost + ' 分'); return; }\n  const payload = { type:'shop', rid:newRid(), time:Date.now(), studentId:s.id, delta:-cost, shopKind:kind, cost, item:'积分商店 · ' + shopItemName(kind) };\n  if(kind === 'avatar'){\n    const before = JSON.stringify(s.avatar || null), after = JSON.stringify(shopState.draft || null);\n    if(before === after){ toast('头像没有变化，不扣积分'); return; }\n    payload.avatar = shopState.draft;\n  }else{\n    const input = $('shopNameInput');\n    const nickname = input ? input.value.trim() : '';\n    if(!nickname){ toast('昵称不能为空'); return; }\n    if(nickname === (s.nickname || '')){ toast('昵称没有变化，不扣积分'); return; }\n    if(nickname === s.name){ toast('昵称不能和姓名相同'); return; }\n    if((data.students||[]).some(x => String(x.id) !== String(s.id) && (x.name === nickname || (x.nickname || '') === nickname))){ toast('该昵称已被其他同学使用，请换一个昵称'); return; }\n    payload.nickname = nickname;\n  }\n  const btn = $('shopDlgOk');\n  btn.disabled = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify(payload) });\n    applyState(Object.assign(body, { me }));\n    closeShopDialog();\n    toast('兑换成功：' + s.name + ' · ' + shopItemName(kind) + '，扣除 ' + cost + ' 分');\n  }catch(err){\n    toast(err.message);\n  }finally{\n    btn.disabled = false;\n  }\n}\n\nfunction toggleFab(){\n  const open = !$('fabItems').classList.contains('show');\n  $('fabItems').classList.toggle('show', open);\n  $('fab').classList.toggle('open', open);\n}\n\nfunction openSheet(kind){\n  if(data && data.pureMode && (kind === 'zoo' || kind === 'petshop' || kind === 'petpk')){\n    toast('纯净模式下已关闭该功能');\n    $('fabItems').classList.remove('show'); $('fab').classList.remove('open');\n    return;\n  }\n  $('fabItems').classList.remove('show'); $('fab').classList.remove('open');\n  if(kind === 'petshop') petShopFilterSidM = '';\n  $('sheet').dataset.kind = kind;\n  $('sheetTitle').textContent = kind === 'records' ? '最近操作记录' : kind === 'rank' ? '积分排行榜' : kind === 'shop' ? '积分商店' : kind === 'pets' ? '宠物' : kind === 'zoo' ? '动物园' : kind === 'petshop' ? '宠物商店' : kind === 'petpk' ? '宠物PK' : kind === 'classes' ? '班级管理' : kind === 'admin' ? '后台' : '我的账号';\n  renderSheet();\n  $('mask').classList.add('show'); $('sheet').classList.add('show');\n  if(kind === 'classes' && token){\n    refreshClasses().then(() => {\n      if($('sheet').classList.contains('show') && $('sheet').dataset.kind === 'classes') renderClassesSheetM();\n    }).catch(() => {});\n  }\n}\nfunction closeSheet(){ $('mask').classList.remove('show'); $('sheet').classList.remove('show'); }\n\nfunction initialOfRecord(r){\n  if(r.kind === 'pick') return '#';\n  if(r.initial && /^[A-Z]$/.test(r.initial)) return r.initial;\n  const s = (data.students||[]).find(x => x.id === r.studentId);\n  return (s && s.initial && /^[A-Z]$/.test(s.initial)) ? s.initial : '#';\n}\n\nfunction isShopKind(r){ return r.kind === 'shop'; }\nfunction recordRow(r){\n  const d = new Date(r.time || Date.now());\n  const time = String(d.getMonth()+1).padStart(2,'0') + '/' + String(d.getDate()).padStart(2,'0') + ' ' + String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');\n  if(r.kind === 'undo' || r.kind === 'redo'){\n    const tag = r.kind === 'undo' ? '撤销' : '恢复';\n    return '<div class=\"rec rec-' + r.kind + '\"><span class=\"rec-tag\">' + tag + '</span>'\n      + '<div class=\"rec-main\"><b>' + esc(r.name) + '</b><span>' + esc(r.item) + ' · ' + time + '</span></div>'\n      + '<span class=\"rec-delta pick\">' + tag + '</span></div>';\n  }\n  const isPick = r.kind === 'pick';\n  const isZoo = r.kind === 'zoo';\n  const isPet = r.kind === 'pet' || (r.locked && !isShopKind(r) && !isZoo);\n  const isShop = r.kind === 'shop' || (r.locked && !isPet && !isZoo);\n  const undone = !!r.undone;\n  const lockIcon = '<svg class=\"mi\"><use href=\"#mi-lock\"></use></svg>';\n  const trashIcon = '<svg class=\"mi\"><use href=\"#mi-trash\"></use></svg>';\n  const tagText = isZoo ? '动物园' : isPet ? '宠物' : isShop ? '兑换' : isPick ? '点名' : '';\n  return '<div class=\"rec' + (undone ? ' undone' : '') + '\">'\n    + (undone ? '<span class=\"rec-tag\">已撤销</span>' : (tagText ? '<span class=\"rec-tag\">' + tagText + '</span>' : ''))\n    + '<div class=\"rec-main\"><b>' + esc(r.name) + '</b><span>' + esc(r.item) + ' · ' + time + '</span></div>'\n    + (undone ? '<span class=\"rec-delta ' + (r.delta>0?'pos':'neg') + '\">' + fmt(r.delta) + '</span><span class=\"rec-del\" title=\"已撤销的记录\">' + lockIcon + '</span>'\n      : isZoo ? '<span class=\"rec-delta ' + (r.delta>0?'pos':'neg') + '\">' + fmt(r.delta) + '</span><span class=\"rec-del\" title=\"动物园兑换记录不可删除\">' + lockIcon + '</span>'\n      : isShop || isPet ? '<span class=\"rec-delta ' + (r.delta>0?'pos':'neg') + '\">' + fmt(r.delta) + '</span><span class=\"rec-del\" title=\"' + (isPet ? '领养记录不可删除' : '消费记录不可删除') + '\">' + lockIcon + '</span>'\n      : isPick ? '<span class=\"rec-delta pick\">随机</span><button class=\"rec-del\" onclick=\"askDelete(\\'' + r.rid + '\\')\">' + trashIcon + '</button>'\n      : '<span class=\"rec-delta ' + (r.delta>0?'pos':'neg') + '\">' + fmt(r.delta) + '</span><button class=\"rec-del\" onclick=\"askDelete(\\'' + r.rid + '\\')\">' + trashIcon + '</button>')\n    + '</div>';\n}\n\nfunction renderSheet(){\n  const kind = $('sheet').dataset.kind || 'records';\n  if(kind === 'records'){\n    const records = (data.records || []).slice(-120).reverse();\n    const counts = {};\n    records.forEach(r => { const k = initialOfRecord(r); counts[k] = (counts[k]||0)+1; });\n    const letters = ['ALL','# '.trim(), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];\n    const chips = ['<button class=\"chip ' + (filterInitial==='ALL'?'on':'') + '\" onclick=\"setFilter(\\'ALL\\')\">全部</button>'];\n    for(const L of letters.slice(1)){\n      if(L === '#'){ chips.push('<button class=\"chip ' + (filterInitial==='#'?'on':'') + '\" onclick=\"setFilter(\\'#\\')\">#</button>'); continue; }\n      chips.push('<button class=\"chip ' + (filterInitial===L?'on':'') + '\" onclick=\"setFilter(\\'' + L + '\\')\">' + L + '</button>');\n    }\n    const list = records.filter(r => filterInitial === 'ALL' || initialOfRecord(r) === filterInitial);\n    $('sheetBody').innerHTML = '<div class=\"filters\">' + chips.join('') + '</div>'\n      + (list.length ? list.map(recordRow).join('') : '<div class=\"empty\">这个首字母下还没有记录</div>');\n    requestAnimationFrame(() => {\n      const on = $('sheetBody').querySelector('.chip.on');\n      if(on && on.scrollIntoView) on.scrollIntoView({ inline:'center', block:'nearest' });\n    });\n  }else if(kind === 'shop'){\n    const list = [...(data.students||[])].sort((a,b) => (Number(b.score)||0) - (Number(a.score)||0));\n    const cards = '<div class=\"shop-cards\">'\n      + '<div class=\"shop-card\"><i class=\"av-i\"><svg class=\"mi\"><use href=\"#mi-image\"></use></svg></i><div><b>换头像</b><span>图片或底色</span></div><em>' + shopCost().avatar + ' 分</em></div>'\n      + '<div class=\"shop-card\"><i class=\"nm-i\"><svg class=\"mi\"><use href=\"#mi-pencil\"></use></svg></i><div><b>换昵称</b><span>换新昵称</span></div><em>' + shopCost().name + ' 分</em></div>'\n      + '</div>';\n    const rows = list.length ? list.map(s => {\n      const canAvatar = (Number(s.score)||0) >= shopCost().avatar;\n      const canName = (Number(s.score)||0) >= shopCost().name;\n      return '<div class=\"shop-stu\">'\n        + mobileAvatarHTML(s)\n        + '<div class=\"shop-stu-info\"><b>' + esc(s.name) + (s.nickname ? '<i class=\"nick-tag\">' + esc(s.nickname) + '</i>' : '') + '</b><span>当前 ' + scoreText(s.score) + ' 分</span></div>'\n        + '<div class=\"shop-stu-score ' + scoreCls(s.score) + '\">' + scoreText(s.score) + '</div>'\n        + '<div class=\"shop-actions\">'\n        + '<button class=\"buy-avatar\" ' + (canAvatar ? '' : 'disabled') + ' onclick=\"shopOpen(\\'avatar\\',\\'' + s.id + '\\')\">换头像 ' + shopCost().avatar + '</button>'\n        + '<button class=\"buy-name\" ' + (canName ? '' : 'disabled') + ' onclick=\"shopOpen(\\'name\\',\\'' + s.id + '\\')\">换昵称 ' + shopCost().name + '</button>'\n        + '</div></div>';\n    }).join('') : '<div class=\"empty\">还没有学生<br>先在电脑端添加学生并登录同步</div>';\n    $('sheetBody').innerHTML = '<div class=\"shop-tip\">用学生自己的积分兑换头像和昵称。兑换会记入最近记录，消费记录不可删除。</div>' + cards + rows;\n  }else if(kind === 'pets'){\n    const now = nowMs();\n    const stuList = data.students || [];\n    const html = stuList.length ? stuList.map(s => {\n      const pets = normalizePets(s.pets).map(p => evolvePet(p, now));\n      const block = petAdoptBlock(s, now);\n      const cards = pets.map(p => petRowM(s, p, now)).join('');\n      const adoptBtn = block.blocked\n        ? '<button class=\"adopt-m\" disabled>冷却 ' + esc(petFormatRemain(block.remainMs)) + '</button>'\n        : '<button class=\"adopt-m\" onclick=\"openPetDialog(\\'' + esc(String(s.id)) + '\\')\">＋ 领养</button>';\n      return '<div class=\"pet-card-m\"><div class=\"pet-head-m\">' + mobileAvatarHTML(s) + '<b>' + esc(s.name) + (s.nickname ? '<i class=\"nick-tag\">' + esc(s.nickname) + '</i>' : '') + '</b>' + adoptBtn + '</div>'\n        + (cards || '<div class=\"empty\" style=\"padding:10px 0\">还没有宠物</div>') + '</div>';\n    }).join('') : '<div class=\"empty\">还没有学生<br>先在电脑端添加学生并登录同步</div>';\n    $('sheetBody').innerHTML = html;\n  }else if(kind === 'zoo'){\n    renderZooSheetM();\n  }else if(kind === 'petshop'){\n    renderPetShopM();\n  }else if(kind === 'petpk'){\n    renderPetPkM();\n  }else if(kind === 'admin'){\n    const price = shopCost();\n    $('sheetBody').innerHTML = '<div class=\"field\"><label>换头像需要积分</label>'\n      + '<input id=\"setShopAvatar\" type=\"number\" inputmode=\"numeric\" min=\"0\" max=\"999\" step=\"1\" value=\"' + price.avatar + '\"></div>'\n      + '<div class=\"field\"><label>换昵称需要积分</label>'\n      + '<input id=\"setShopName\" type=\"number\" inputmode=\"numeric\" min=\"0\" max=\"999\" step=\"1\" value=\"' + price.name + '\"></div>'\n      + '<div class=\"field\"><label>领养宠物需要积分</label>'\n      + '<input id=\"setShopPet\" type=\"number\" inputmode=\"numeric\" min=\"0\" max=\"999\" step=\"1\" value=\"' + price.pet + '\"></div>'\n      + ((data && data.pureMode) ? '' : ('<div class=\"field\"><label>动物园收益较慢的班级前 N 名（0 表示不限制）</label>'\n      + '<input id=\"setZooTopLimit\" type=\"number\" inputmode=\"numeric\" min=\"0\" max=\"999\" step=\"1\" value=\"' + normalizeZooTopLimit(data && data.zooTopLimit) + '\">'\n      + '<div class=\"zoo-meta-m\" style=\"margin:0 2px\">默认前 6 名：宠物可以正常进动物园，但收益较慢，每 7 小时 1 枚金币（普通为每 3 小时 1 枚）；填 0 表示所有同学都按普通速度。</div></div>'))\n      + '<button class=\"btn-main\" id=\"setShopSave\" onclick=\"saveShopPrice()\">保存</button>'\n      + '<div class=\"field\" style=\"margin-top:16px;border-top:1px solid var(--line);padding-top:14px\"><label>宠物暂停计时的节假日</label>'\n      + '<div class=\"holiday-form-m\"><input class=\"h-name-m\" id=\"holNameM\" maxlength=\"20\" placeholder=\"名称（如 寒假）\">'\n      + '<input id=\"holStartM\" type=\"date\"><input id=\"holEndM\" type=\"date\"></div>'\n      + '<button class=\"btn-main\" style=\"height:40px;font-size:13px;margin-top:8px\" onclick=\"mobileAddHoliday()\">添加节假日</button>'\n      + '<div id=\"holListM\" class=\"holiday-list-m\"></div></div>';\n    renderHolidayListM();\n  }else if(kind === 'classes'){\n    renderClassesSheetM();\n  }else if(kind === 'rank'){\n    const list = zooRankedStudents(data && data.students);\n    $('sheetBody').innerHTML = list.length ? list.map((s,i) => {\n      const cls = i===0?'top1':i===1?'top2':i===2?'top3':'';\n      return '<div class=\"rank\"><span class=\"rank-no ' + cls + '\">' + (i+1) + '</span>'\n        + '<span class=\"rank-name\">' + esc(s.name) + (s.nickname ? '<i class=\"rank-nick\">' + esc(s.nickname) + '</i>' : '') + '</span>'\n        + '<span class=\"rank-score ' + scoreCls(s.score) + '\">' + scoreText(s.score) + '</span></div>';\n    }).join('') : '<div class=\"empty\">暂无排行榜数据</div>';\n  }else{\n    const isAdmin = me && (me.role === 'admin' || me.isAdmin);\n    $('sheetBody').innerHTML = '<div class=\"me-card\"><div class=\"name\">' + esc(me ? me.name : '老师')\n      + (isAdmin ? '<span class=\"role\">管理员</span>' : '<span class=\"role\">老师</span>') + '</div>'\n      + '<p>与电脑端实时同步</p></div>'\n      + '<div class=\"me-pure-m\"><div class=\"txt\"><b>纯净模式</b><span>' + ((data && data.pureMode) ? '已开启：宠物商店、动物园和宠物PK已隐藏' : '关闭：显示全部功能') + '</span></div><button class=\"me-pure-btn' + ((data && data.pureMode) ? ' on' : '') + '\" onclick=\"togglePureModeM()\">' + ((data && data.pureMode) ? '已开启' : '已关闭') + '</button></div>'\n      + '<div class=\"me-about-m\"><b class=\"sec\">关于软件</b>'\n      + '<div class=\"arow\"><b>软件名称</b><span>班级积分大师（Class Score Master）</span></div>'\n      + '<div class=\"arow\"><b>当前版本</b><span>v2.18.0</span></div>'\n      + '<div class=\"arow\"><b>开发与版权</b><span>© MengYou® Studio™ 梦犹®工作室™</span></div>'\n      + '<div class=\"arow\"><b>软件说明</b><span>面向课堂的积分管理、宠物养成与班级管理工具，支持电脑端与手机网页版实时同步。</span></div>'\n      + '<div class=\"arow\"><b>开源许可</b><span>MIT License（第三方音色等素材除外，详见 THIRD_PARTY_VOICES.md）</span></div></div>'\n      + '<button class=\"me-about-btn\" onclick=\"openProjectHomeM()\">访问 GitHub 仓库</button>'\n      + '<button class=\"me-btn\" onclick=\"logout()\">退出登录</button>';\n  }\n}\nfunction petInZooM(s, p){\n  if(!s || !p || p.dead) return false;\n  return zooIsInZoo(data && data.zoo, s.id, p.id);\n}\nfunction zooItemViewM(ownerId, petId, now){\n  const z = normalizeZoo(data && data.zoo);\n  zooTickAll(z, (data && data.students) || [], now || nowMs(), null, normalizeZooTopLimit(data && data.zooTopLimit));\n  const key = zooKeyOf(ownerId, petId);\n  return z.items.find(it => zooKeyOf(it.ownerId, it.petId) === key) || null;\n}\nfunction petDeadTipM(s, now){\n  return '已离开，现在可以重新领养';\n}\nfunction petRowM(s, p, now){\n  const st = petStatusOf(p);\n  const k = petKindOf(p.kind);\n  const tr = petTraitText(p.kind);\n  const age = petAgeInfo(p, now);\n  const pure = !!(data && data.pureMode);\n  const inZoo = !pure && petInZooM(s, p);\n  const rankInfo = (!pure && !p.dead && !inZoo) ? zooRankInfo((data && data.students) || [], s.id, data && data.zooTopLimit) : null;\n  const label = { dead:'已离开', sick:'生病', hungry:'饥饿', sad:'伤心', happy:'开心' }[st] || '开心';\n  const gear = pure ? '' : petEquipText(p);\n  let extra = '';\n  if(st === 'sick'){\n    extra = '<div class=\"pet-left-m\" style=\"color:#dc2626\">快喂食！生命值归零会直接离开</div>';\n  }else if(st === 'dead'){\n    extra = '<div class=\"pet-left-m\">' + esc(petDeadTipM(s, now)) + '</div>';\n  }else if(gear){\n    extra = '<div class=\"pet-left-m\">' + esc(gear) + '</div>';\n  }\n  return '<div class=\"pet-row-m' + (inZoo ? ' in-zoo' : '') + '\" data-sid=\"' + esc(String(s.id)) + '\" data-pid=\"' + esc(p.id) + '\" onclick=\"openPetDetailM(this.dataset.sid,this.dataset.pid)\">'\n    + '<div class=\"pet-av-m' + (p.dead ? ' dead' : '') + '\">' + petSvgFor(p, 48, now) + '</div>'\n    + '<div class=\"pet-info-m\"><b>' + esc(k.name) + '<span class=\"pet-tag-m age\">' + esc(age.name) + '</span><span class=\"pet-tag-m ' + st + '\">' + label + '</span><span class=\"pet-tag-m\">' + esc(tr.ease) + '</span>' + (inZoo ? '<span class=\"zoo-tag-m\">动物园中</span>' : '') + '</b>'\n    + '<div class=\"pet-bars-m\"><span class=\"hp\" title=\"生命 ' + p.hp + '\"><em style=\"width:' + Math.max(0, Math.min(100, p.hp)) + '%\"></em></span>'\n    + '<span class=\"hunger\" title=\"饱食 ' + p.hunger + '\"><em style=\"width:' + Math.max(0, Math.min(100, p.hunger)) + '%\"></em></span>'\n    + '<span class=\"love\" title=\"亲密 ' + p.intimacy + '\"><em style=\"width:' + Math.max(0, Math.min(100, p.intimacy)) + '%\"></em></span></div>'\n    + extra + '</div>'\n    + ((!pure && !p.dead) ? (inZoo\n        ? '<button class=\"pet-zoo-btn-m\" onclick=\"event.stopPropagation();mobileRowZooM(this)\" data-sid=\"' + esc(String(s.id)) + '\" data-pid=\"' + esc(p.id) + '\">接回</button>'\n        : '<button class=\"pet-zoo-btn-m' + (rankInfo && rankInfo.slow ? ' pet-zoo-slow-m' : '') + '\"' + (rankInfo && rankInfo.slow ? ' title=\"' + esc('前 ' + rankInfo.limit + ' 名收益较慢：每 7 小时 1 枚金币') + '\"' : '') + ' onclick=\"event.stopPropagation();mobileRowZooM(this)\" data-sid=\"' + esc(String(s.id)) + '\" data-pid=\"' + esc(p.id) + '\">动物园</button>') : '')\n    + '</div>';\n}\nfunction petAttrGridHTMLM(kind){\n  const tr = petTraitText(kind);\n  return '<div class=\"pet-attrs-m\">'\n    + '<div><b>' + esc(tr.food) + '</b>食量</div>'\n    + '<div><b>' + esc(tr.body) + '</b>体质</div>'\n    + '<div><b>' + esc(tr.bond) + '</b>黏人</div></div>';\n}\nfunction petPickInfoHTMLM(kind, mode){\n  const k = petKindOf(kind);\n  const tr = petTraitText(kind);\n  return '<div class=\"pih\">' + petSvg(kind, 42) + '<div><b>' + esc(k.name) + '</b> <span class=\"pet-ease-m ' + tr.easeKey + '\">' + esc(tr.ease) + '</span></div></div>'\n    + petAttrGridHTMLM(kind)\n    + (mode === 'replace' ? '<div class=\"shop-balance\" style=\"margin:6px 0 0\">花费 ' + PET_REPLACE_COST + ' 积分，更换后 3 天内不能再买宠物</div>' : '');\n}\nfunction renderPetDialogM(){\n  const s = (data.students || []).find(x => String(x.id) === String(petAdoptSid));\n  if(!s){ closePetDialog(); return; }\n  const firstFree = !petFirstFreeUsed(s);\n  $('petDlgTitle').textContent = petDialogMode === 'replace' ? '更换宠物' : '领养宠物';\n  if(petDialogMode === 'replace'){\n    $('petDlgDesc').textContent = '当前 ' + scoreText(s.score) + ' 分';\n    $('petDlgOk').textContent = '确认更换（-' + PET_REPLACE_COST + ' 积分）';\n  }else{\n    $('petDlgDesc').textContent = firstFree ? ('首次领养免费，当前 ' + scoreText(s.score) + ' 分') : ('领养扣 ' + shopCost().pet + ' 积分，当前 ' + scoreText(s.score) + ' 分');\n    $('petDlgOk').textContent = firstFree ? '确认领养（首次免费）' : ('确认领养（-' + shopCost().pet + ' 积分）');\n  }\n  $('petGridBody').innerHTML = PET_KINDS.map(k => {\n    const tr = petTraitText(k.id);\n    return '<button class=\"pet-pick-m' + (petPickKindM === k.id ? ' on' : '') + '\" onclick=\"selectPetKindM(\\'' + k.id + '\\')\">'\n      + petSvg(k.id, 44) + '<span>' + esc(k.name) + '</span><span style=\"font-size:8px;color:var(--muted)\">' + esc(tr.ease) + '</span></button>';\n  }).join('');\n  $('petPickInfoM').innerHTML = petPickInfoHTMLM(petPickKindM, petDialogMode);\n  $('petDialog').classList.add('show');\n}\nfunction selectPetKindM(kind){\n  if(!PET_ATTRS[kind]) return;\n  petPickKindM = kind;\n  renderPetDialogM();\n}\nfunction openPetDialog(sid){\n  const s = (data.students || []).find(x => String(x.id) === String(sid));\n  if(!s) return;\n  const block = petAdoptBlock(s, nowMs());\n  if(block.blocked){\n    toast('更换宠物后要过 3 天才能再买宠物（还剩 ' + petFormatRemain(block.remainMs) + '）');\n    return;\n  }\n  petAdoptSid = s.id;\n  petDialogMode = 'adopt';\n  petReplacePid = null;\n  petPickKindM = PET_KINDS[0].id;\n  renderPetDialogM();\n}\nfunction openPetReplaceDialog(sid, pid){\n  const s = (data.students || []).find(x => String(x.id) === String(sid));\n  if(!s) return;\n  const pet = normalizePets(s.pets).find(p => String(p.id) === String(pid));\n  if(!pet || pet.dead){ toast('这只宠物已经离开了'); return; }\n  petAdoptSid = s.id;\n  petDialogMode = 'replace';\n  petReplacePid = pet.id;\n  petPickKindM = (PET_KINDS.find(k => k.id !== pet.kind) || PET_KINDS[0]).id;\n  renderPetDialogM();\n}\nfunction closePetDialog(){\n  $('petDialog').classList.remove('show');\n  petAdoptSid = null; petDialogMode = 'adopt'; petReplacePid = null;\n}\nfunction mobileConfirmPetPick(){\n  if(petDialogMode === 'replace') mobileReplacePet(petAdoptSid, petReplacePid, petPickKindM);\n  else mobileAdoptPet(petPickKindM);\n}\nasync function mobileAdoptPet(kind){\n  if(!petAdoptSid || busy) return;\n  busy = true;\n  const sid = petAdoptSid;\n  const s0 = (data.students || []).find(x => String(x.id) === String(sid));\n  const firstFree = s0 ? !petFirstFreeUsed(s0) : false;\n  const petPrice = shopCost().pet;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({\n      type:'petAdopt', rid:newRid(), time:Date.now(), studentId:sid, kind, label:petKindOf(kind).name\n    }) });\n    applyState(Object.assign(body, { me }));\n    closePetDialog();\n    toast(firstFree ? ('已领养「' + petKindOf(kind).name + '」，首次领养免费') : ('已领养「' + petKindOf(kind).name + '」，扣除 ' + petPrice + ' 积分'));\n  }catch(err){\n    toast(err.message);\n  }finally{ busy = false; }\n}\nasync function mobileReplacePet(sid, pid, kind){\n  if(!sid || !pid || busy) return;\n  busy = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({\n      type:'petReplace', rid:newRid(), time:Date.now(), studentId:sid, petId:pid, kind\n    }) });\n    applyState(Object.assign(body, { me }));\n    closePetDialog();\n    toast('已更换为「' + petKindOf(kind).name + '」，扣除 ' + PET_REPLACE_COST + ' 积分；3 天内不能再买宠物');\n    if($('petDetailDialog').classList.contains('show')) openPetDetailM(sid, pid);\n  }catch(err){\n    toast(err.message);\n  }finally{ busy = false; }\n}\nfunction openPetDetailM(sid, pid){\n  const s = (data.students || []).find(x => String(x.id) === String(sid));\n  if(!s) return;\n  const now = nowMs();\n  const p = normalizePets(s.pets).map(x => evolvePet(x, now)).find(x => String(x.id) === String(pid));\n  if(!p){ toast('没有找到这只宠物'); return; }\n  petDetailM = { sid:s.id, pid:p.id };\n  const k = petKindOf(p.kind);\n  const tr = petTraitText(p.kind);\n  const st = petStatusOf(p);\n  const age = petAgeInfo(p, now);\n  const label = { dead:'已离开', sick:'生病', hungry:'饥饿', sad:'伤心', happy:'开心' }[st] || '开心';\n  const pure = !!(data && data.pureMode);\n  const inZoo = !pure && petInZooM(s, p);\n  const zi = inZoo ? zooItemViewM(s.id, p.id, now) : null;\n  const gear = pure ? '' : petEquipText(p);\n  const zcoins = zi ? zooWholeCoins(zi) : 0;\n  const zshown = zi ? zooCoinText(zi) : '0';\n  const zv = zi ? Math.max(0, Math.floor(petNum(zi.visits, 0))) : 0;\n  const rankInfo = (!pure && st !== 'dead') ? zooRankInfo((data && data.students) || [], s.id, data && data.zooTopLimit) : { slow:false, rank:0, limit:0, name:'' };\n  let zooHTML = '';\n  if(!pure && st !== 'dead' && inZoo && zi){\n    zooHTML = '<div class=\"zoo-detail-m\"><div class=\"zt\"><svg class=\"mi\"><use href=\"#mi-coin\"></use></svg>动物园金币 <b>' + zshown + '</b> 枚 · 游客参观 ' + zv + ' 次</div>'\n      + '<div>当前收益：' + (rankInfo.slow ? '较慢 · 每 7 小时 1 枚金币' : '普通 · 每 3 小时 1 枚金币') + '</div>'\n      + '<div>下次 +1 金币：' + esc(petFormatRemain(zooRemainingMs(zi, now, rankInfo.slow))) + '</div>'\n      + (zcoins >= 1 ? '<button onclick=\"mobileDetailZooExchange()\"><svg class=\"mi\"><use href=\"#mi-coin\"></use></svg>兑换 ' + zcoins + ' 积分</button>' : '')\n      + '</div>';\n  }\n  $('petDetailBodyM').innerHTML = '<div class=\"pet-detail-head-m\">'\n    + '<div class=\"pav' + (p.dead ? ' dead' : '') + '\">' + petSvgFor(p, 64, now) + '</div>'\n    + '<div><div class=\"pname\">' + esc(k.name) + ' <span class=\"pet-ease-m ' + tr.easeKey + '\">' + esc(tr.ease) + '</span></div>'\n    + '<div class=\"psub\">' + esc(s.name) + (s.nickname ? '（' + esc(s.nickname) + '）' : '') + ' · ' + esc(age.name) + ' · ' + label + (inZoo ? ' · 动物园中' : '') + '</div></div></div>'\n    + '<div class=\"pet-detail-bars-m\">'\n    + '<div class=\"row\"><span>生命</span><div class=\"bar hp\"><em style=\"width:' + Math.max(0, Math.min(100, p.hp)) + '%\"></em></div></div>'\n    + '<div class=\"row\"><span>饱食</span><div class=\"bar hunger\"><em style=\"width:' + Math.max(0, Math.min(100, p.hunger)) + '%\"></em></div></div>'\n    + '<div class=\"row\"><span>亲密</span><div class=\"bar love\"><em style=\"width:' + Math.max(0, Math.min(100, p.intimacy)) + '%\"></em></div></div></div>'\n    + petAgeLineHTML(p, now)\n    + petAttrGridHTMLM(p.kind)\n    + (gear ? '<div class=\"petshop-gear-m\">' + esc(gear) + '</div>' : '')\n    + (st === 'dead' ? '<div class=\"pet-left-m\">' + esc(petDeadTipM(s, now)) + '</div>' : '')\n    + (st === 'sick' ? '<div class=\"pet-left-m\" style=\"color:#dc2626\">快喂食！生命值归零会直接离开</div>' : '')\n    + zooHTML\n    + ((!pure && st !== 'dead' && !inZoo && rankInfo.slow) ? '<div class=\"pet-zoo-limit-m\">' + esc(zooSlowTip(rankInfo)) + '。</div>' : '');\n  let acts = '';\n  if(st !== 'dead'){\n    if(!pure) acts += '<button onclick=\"closePetDetailM();openSheet(\\'petshop\\')\">宠物商店</button>';\n    acts += '<button onclick=\"openPetReplaceDialog(petDetailM.sid,petDetailM.pid)\">花 ' + PET_REPLACE_COST + ' 积分更换</button>';\n    acts += '<button class=\"danger\" onclick=\"mobileDetailAbandon()\">舍弃宠物（' + PET_ABANDON_COST + ' 积分）</button>';\n    if(!pure){\n      if(inZoo) acts += '<button onclick=\"mobileDetailZooToggle()\">从动物园接回</button>';\n      else acts += '<button onclick=\"mobileDetailZooToggle()\"' + (rankInfo.slow ? ' title=\"' + esc('前 ' + rankInfo.limit + ' 名收益较慢：每 7 小时 1 枚金币') + '\"' : '') + '>送进动物园</button>';\n    }\n  }else{\n    acts += '<button class=\"primary\" onclick=\"closePetDetailM();openPetDialog(\\'' + esc(String(s.id)) + '\\')\">重新领养</button>';\n  }\n  acts += st === 'dead'\n    ? '<button onclick=\"closePetDetailM()\">关闭</button>'\n    : '<button class=\"primary\" onclick=\"closePetDetailM()\">关闭</button>';\n  $('petDetailActionsM').innerHTML = acts;\n  $('petDetailDialog').classList.add('show');\n}\nasync function mobileDetailAbandon(){\n  if(!petDetailM || busy) return;\n  const sid = petDetailM.sid, pid = petDetailM.pid;\n  const s = (data.students || []).find(x => String(x.id) === String(sid));\n  if(!s) return;\n  const now = nowMs();\n  const target = normalizePets(s.pets).map(p => evolvePet(p, now)).find(p => String(p.id) === String(pid));\n  if(!target){ toast('没有找到这只宠物'); return; }\n  if(target.dead){ toast('这只宠物已经离开了'); return; }\n  const k = petKindOf(target.kind);\n  if(!confirm('确定舍弃「' + k.name + '」吗？将扣除 ' + PET_ABANDON_COST + ' 积分。')) return;\n  busy = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({\n      type:'petAbandon', rid:newRid(), time:Date.now(), studentId:sid, petId:pid\n    }) });\n    applyState(Object.assign(body, { me }));\n    closePetDetailM();\n    toast('已舍弃「' + k.name + '」 -' + PET_ABANDON_COST + ' 分');\n    if($('sheet').classList.contains('show')) renderSheet();\n  }catch(err){\n    toast(err.message);\n  }finally{ busy = false; }\n}\nfunction closePetDetailM(){ $('petDetailDialog').classList.remove('show'); petDetailM = null; }\nasync function mobileDetailZooToggle(){\n  if(data && data.pureMode){ toast('纯净模式下已关闭动物园'); return; }\n  if(!petDetailM || busy) return;\n  const sid = petDetailM.sid, pid = petDetailM.pid;\n  const currently = petInZooM({ id:sid }, { id:pid, dead:false });\n  const ok = currently ? await mobileZooRemoveM(sid, pid) : await mobileZooPlaceM(sid, pid);\n  if(ok && $('petDetailDialog').classList.contains('show')) openPetDetailM(sid, pid);\n}\nasync function mobileDetailZooExchange(){\n  if(data && data.pureMode){ toast('纯净模式下已关闭动物园'); return; }\n  if(!petDetailM || busy) return;\n  const sid = petDetailM.sid, pid = petDetailM.pid;\n  const ok = await mobileZooExchangeM(sid, pid);\n  if(ok && $('petDetailDialog').classList.contains('show')) openPetDetailM(sid, pid);\n}\nasync function mobileRowZooM(el){\n  if(data && data.pureMode){ toast('纯净模式下已关闭动物园'); return; }\n  if(!el || busy) return;\n  const sid = el.dataset.sid, pid = el.dataset.pid;\n  const currently = petInZooM({ id:sid }, { id:pid, dead:false });\n  const ok = currently ? await mobileZooRemoveM(sid, pid) : await mobileZooPlaceM(sid, pid);\n  if(ok && $('sheet').classList.contains('show')) renderSheet();\n}\n\n/* ================= 手机端动物园（2.14.0 全班共用） ================= */\nfunction findStudentM(id){ return ((data && data.students) || []).find(x => String(x.id) === String(id)); }\nasync function mobileZooPlaceM(sid, pid){\n  if(data && data.pureMode){ toast('纯净模式下已关闭动物园'); return false; }\n  if(busy) return false;\n  const info = zooRankInfo((data && data.students) || [], sid, data && data.zooTopLimit);\n  busy = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({\n      type:'zooPlace', rid:newRid(), studentId:String(sid), petId:String(pid)\n    }) });\n    applyState(Object.assign(body, { me }));\n    toast(info && info.slow ? '已送进动物园（前 ' + info.limit + ' 名收益较慢：每 7 小时 1 枚金币）' : '已送进动物园');\n    return true;\n  }catch(err){\n    toast(err.message);\n    return false;\n  }finally{ busy = false; }\n}\nasync function mobileZooRemoveM(sid, pid){\n  if(data && data.pureMode){ toast('纯净模式下已关闭动物园'); return false; }\n  if(busy) return false;\n  busy = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({\n      type:'zooRemove', rid:newRid(), studentId:String(sid), petId:String(pid)\n    }) });\n    applyState(Object.assign(body, { me }));\n    toast('已接回宠物');\n    return true;\n  }catch(err){\n    toast(err.message);\n    return false;\n  }finally{ busy = false; }\n}\nasync function mobileZooExchangeM(sid, pid){\n  if(data && data.pureMode){ toast('纯净模式下已关闭动物园'); return false; }\n  if(busy) return false;\n  busy = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({\n      type:'zooExchange', rid:newRid(), time:Date.now(), studentId:String(sid), petId:String(pid)\n    }) });\n    applyState(Object.assign(body, { me }));\n    const s = findStudentM(sid);\n    toast('已兑换积分' + (s ? '到「' + s.name + '」的账上' : ''));\n    return true;\n  }catch(err){\n    toast(err.message);\n    return false;\n  }finally{ busy = false; }\n}\nfunction renderZooSheetM(){\n  const now = nowMs();\n  const students = (data && data.students) || [];\n  const zl = normalizeZooTopLimit(data && data.zooTopLimit);\n  const items = zooVisibleItems(data && data.zoo, students, now, zl);\n  const totalCoins = items.reduce((a, it) => a + zooCoinTotal(it), 0);\n  const totalVisits = items.reduce((a, it) => a + Math.max(0, Math.floor(petNum(it.visits, 0))), 0);\n  const limitNote = '<div class=\"zoo-limit-m\">规则：' + (zl > 0 ? ('班级积分前 ' + zl + ' 名的宠物也能进动物园，但收益较慢：每 7 小时 1 枚金币（普通为每 3 小时 1 枚金币）；可在后台调整，0 表示不限制') : '所有同学的宠物进动物园后都按普通速度收益：每 3 小时 1 枚金币') + '</div>';\n  const summary = limitNote + '<div class=\"zoo-summary-m\">'\n    + '<div class=\"zoo-stat-m\"><b>' + items.length + ' 只</b>动物园宠物</div>'\n    + '<div class=\"zoo-stat-m\"><b><svg class=\"mi\"><use href=\"#mi-coin\"></use></svg>' + zooCoinValueText(totalCoins) + '</b>累计金币</div>'\n    + '<div class=\"zoo-stat-m\"><b><svg class=\"mi\"><use href=\"#mi-visitor\"></use></svg>' + totalVisits + '</b>游客参观</div></div>';\n  if(!items.length){\n    $('sheetBody').innerHTML = summary + '<div class=\"zoo-empty-m\">动物园里还没有宠物<br>在宠物详情里点「送进动物园」</div>';\n    return;\n  }\n  const cards = items.map(it => {\n    const entry = zooPetEntry(students, it.ownerId, it.petId, now);\n    if(!entry) return '';\n    const s = entry.owner, p = entry.pet;\n    const k = petKindOf(p.kind);\n    const coins = zooWholeCoins(it);\n    const shown = zooCoinText(it);\n    const visits = Math.max(0, Math.floor(petNum(it.visits, 0)));\n    const slow = !!zooRankInfo(students, it.ownerId, zl).slow;\n    return '<div class=\"zoo-card-m\" data-sid=\"' + esc(String(s.id)) + '\" data-pid=\"' + esc(String(p.id)) + '\" onclick=\"openPetDetailM(this.dataset.sid,this.dataset.pid)\">'\n      + '<div class=\"zoo-card-head-m\"><div class=\"zoo-av-m\">' + petSvgFor(p, 38, now) + '</div><div class=\"zoo-who-m\"><b>' + esc(k.name) + '</b><span>' + esc(s.name) + (s.nickname ? '（' + esc(s.nickname) + '）' : '') + '</span></div>' + (slow ? '<span class=\"zoo-slow-tag-m\">收益较慢 · 7 小时/枚</span>' : '') + '</div>'\n      + '<div class=\"zoo-coin-m\"><svg class=\"mi\"><use href=\"#mi-coin\"></use></svg>已赚金币 <b>' + shown + '</b></div>'\n      + '<div class=\"zoo-meta-m\"><svg class=\"mi\"><use href=\"#mi-visitor\"></use></svg>游客参观 ' + visits + ' 次<span>·</span>下次 +1 金币 ' + esc(petFormatRemain(zooRemainingMs(it, now, slow))) + '</div>'\n      + '<div class=\"zoo-actions-m\">'\n      + (coins >= 1 ? '<button class=\"primary\" onclick=\"event.stopPropagation();mobileZooExchangeM(\\'' + esc(String(s.id)) + '\\',\\'' + esc(String(p.id)) + '\\').then(ok=>{if(ok&&$(\\'sheet\\').classList.contains(\\'show\\'))renderSheet();})\"><svg class=\"mi\"><use href=\"#mi-coin\"></use></svg>兑换 ' + coins + ' 积分</button>' : '')\n      + '<button onclick=\"event.stopPropagation();mobileZooRemoveM(\\'' + esc(String(s.id)) + '\\',\\'' + esc(String(p.id)) + '\\').then(ok=>{if(ok&&$(\\'sheet\\').classList.contains(\\'show\\'))renderSheet();})\">接回</button>'\n      + '</div></div>';\n  }).join('');\n  $('sheetBody').innerHTML = summary + cards;\n}\n\n/* ================= 手机端宠物商店 ================= */\nlet petShopFilterSidM = '';\nfunction renderPetShopM(){\n  const allEntries = allAlivePetEntriesM();\n  if(!allEntries.length){ $('sheetBody').innerHTML = '<div class=\"empty\">还没有存活的宠物</div>'; return; }\n  const owners = [];\n  const seenOwners = new Set();\n  allEntries.forEach(({s}) => { const sid = String(s.id); if(!seenOwners.has(sid)){ seenOwners.add(sid); owners.push(s); } });\n  if(petShopFilterSidM && !seenOwners.has(String(petShopFilterSidM))) petShopFilterSidM = '';\n  const entries = petShopFilterSidM ? allEntries.filter(({s}) => String(s.id) === String(petShopFilterSidM)) : allEntries;\n  const options = owners.map(s => '<option value=\"' + esc(String(s.id)) + '\"' + (String(s.id) === String(petShopFilterSidM) ? ' selected' : '') + '>' + esc(s.name) + (s.nickname ? '（' + esc(s.nickname) + '）' : '') + '</option>').join('');\n  const filter = '<div class=\"petshop-filter-m\"><svg class=\"mi\"><use href=\"#mi-user\"></use></svg><select id=\"petShopFilterSelM\" aria-label=\"选择学生\" onchange=\"petShopFilterSidM=this.value;renderPetShopM()\"><option value=\"\">全部学生（全班）</option>' + options + '</select></div>';\n  const si = id => PET_SHOP_ITEMS.find(x => x.id === id).icon;\n  const legend = '<div class=\"zoo-meta-m\" style=\"margin:0 2px 8px\">' + si('medicine') + ' 治愈/生命+30/强化+5（上限30） · ' + si('armor') + ' 生命消耗-25% · ' + si('toy') + ' 每小时亲密+1 · ' + si('trough') + ' 加分存粮，饥饿低于25自动吃</div>';\n  $('sheetBody').innerHTML = filter + legend + entries.map(({s, p}) => {\n    const k = petKindOf(p.kind);\n    const items = PET_SHOP_ITEMS.map(it => {\n      const owned = (it.id === 'armor' && p.equip.armor) || (it.id === 'toy' && p.equip.toy) || (it.id === 'trough' && p.equip.trough);\n      const full = it.id === 'medicine' && p.enhance >= PET_ENHANCE_MAX && p.hp >= 100 && !p.sick;\n      const poor = Number(s.score || 0) < it.price;\n      const dis = owned || full || poor;\n      const tip = owned ? '已拥有' : full ? '已满' : poor ? '积分不足' : it.desc;\n      return '<button class=\"petshop-item-m\"' + (dis ? ' disabled' : '') + ' title=\"' + esc(tip) + '\" onclick=\"petShopBuyM(\\'' + esc(String(s.id)) + '\\',\\'' + esc(String(p.id)) + '\\',\\'' + it.id + '\\')\">' + it.icon + ' ' + esc(it.name) + '<em>' + it.price + ' 分</em></button>';\n    }).join('');\n    return '<div class=\"petshop-card-m\"><div class=\"petshop-head-m\"><div class=\"pav-m\">' + petSvgFor(p, 38, nowMs()) + '</div><div><b>' + esc(k.name) + '</b><br><span>' + esc(s.name) + ' · ' + scoreText(s.score) + ' 分</span></div></div>'\n      + '<div class=\"petshop-gear-m\">' + esc(petEquipText(p) || '未装备道具') + '</div>'\n      + '<div class=\"petshop-items-m\">' + items + '</div></div>';\n  }).join('');\n}\nasync function petShopBuyM(sid, pid, itemId){\n  if(busy) return;\n  busy = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({\n      type:'petShop', rid:newRid(), time:Date.now(), studentId:sid, petId:pid, itemId:itemId\n    }) });\n    applyState(Object.assign(body, { me }));\n    const it = PET_SHOP_MAP[itemId];\n    toast('已购买「' + (it ? it.name : itemId) + '」，扣除 ' + (it ? it.price : 0) + ' 积分');\n    if($('sheet').classList.contains('show')) renderSheet();\n  }catch(err){\n    toast(err.message);\n  }finally{ busy = false; }\n}\n\n/* ================= 手机端宠物 PK ================= */\nlet petPkM = { a:'', b:'', result:'' };\nfunction petPkKeyM(s, p){ return String(s.id) + '|' + String(p.id); }\nfunction allAlivePetEntriesM(){\n  const now = nowMs();\n  const out = [];\n  ((data && data.students) || []).forEach(s => {\n    normalizePets(s.pets).map(p => evolvePet(p, now)).forEach(p => {\n      if(!p.dead) out.push({ s:s, p:p });\n    });\n  });\n  return out;\n}\nfunction petPkEntryM(key){\n  const raw = String(key || '');\n  const pos = raw.indexOf('|');\n  if(pos < 0) return null;\n  const sid = raw.slice(0, pos), pid = raw.slice(pos + 1);\n  const s = ((data && data.students) || []).find(x => String(x.id) === sid);\n  if(!s) return null;\n  const now = nowMs();\n  const p = normalizePets(s.pets).map(x => evolvePet(x, now)).find(x => String(x.id) === pid && !x.dead);\n  return p ? { s:s, p:p } : null;\n}\nfunction petPkSelectHTMLM(which, selected){\n  const entries = allAlivePetEntriesM();\n  return '<select onchange=\"petPkSetM(\\'' + which + '\\',this.value)\">'\n    + entries.map(e => {\n      const key = petPkKeyM(e.s, e.p);\n      return '<option value=\"' + esc(key) + '\"' + (key === selected ? ' selected' : '') + '>' + esc(e.s.name) + ' · ' + esc(petKindOf(e.p.kind).name) + '（' + esc(petTraitText(e.p.kind).ease) + '）</option>';\n    }).join('') + '</select>';\n}\nfunction petPkSideHTMLM(which, entry){\n  if(!entry) return '<div class=\"petpk-side-m\">请选择宠物</div>';\n  const gear = petEquipText(entry.p);\n  return '<div class=\"petpk-side-m\">' + petPkSelectHTMLM(which, which === 'a' ? petPkM.a : petPkM.b)\n    + '<div class=\"petpk-pet-m\">' + petSvgFor(entry.p, 42, nowMs()) + '<div><b>' + esc(entry.s.name) + ' · ' + esc(petKindOf(entry.p.kind).name) + '</b>'\n    + '<span>战力 ' + petPkScore(entry.p) + (gear ? ' · ' + esc(gear) : '') + '</span></div></div>'\n    + petAttrGridHTMLM(entry.p.kind) + '</div>';\n}\nfunction renderPetPkM(){\n  const entries = allAlivePetEntriesM();\n  if(entries.length < 2){ $('sheetBody').innerHTML = '<div class=\"empty\">至少需要两只存活的宠物才能PK</div>'; return; }\n  if(!petPkEntryM(petPkM.a)) petPkM.a = petPkKeyM(entries[0].s, entries[0].p);\n  if(!petPkEntryM(petPkM.b)){\n    const other = entries.find(e => petPkKeyM(e.s, e.p) !== petPkM.a) || entries[0];\n    petPkM.b = petPkKeyM(other.s, other.p);\n  }\n  const ea = petPkEntryM(petPkM.a), eb = petPkEntryM(petPkM.b);\n  if(!ea || !eb){ $('sheetBody').innerHTML = '<div class=\"empty\">请选择两只存活的宠物</div>'; return; }\n  const calc = petPkCalc(ea.p, eb.p, () => 1);\n  const pA = Math.round(calc.probA * 100), pB = 100 - pA;\n  $('sheetBody').innerHTML = '<div class=\"petpk-grid-m\">' + petPkSideHTMLM('a', ea) + '<div class=\"petpk-vs-m\">VS</div>' + petPkSideHTMLM('b', eb) + '</div>'\n    + '<div class=\"petpk-prob-m\">' + esc(ea.s.name) + ' 胜率 ' + pA + '% · ' + esc(eb.s.name) + ' 胜率 ' + pB + '%</div>'\n    + (petPkM.result ? '<div class=\"petpk-result-m\">' + esc(petPkM.result) + '</div>' : '')\n    + '<button class=\"btn-main\" style=\"margin-top:10px\" onclick=\"petPkRunM()\">开始PK</button>';\n}\nfunction petPkSetM(which, value){\n  petPkM[which] = String(value || '');\n  petPkM.result = '';\n  renderSheet();\n}\nfunction petPkRunM(){\n  if(petPkM.a === petPkM.b){ toast('请选择两只不同的宠物'); return; }\n  const ea = petPkEntryM(petPkM.a), eb = petPkEntryM(petPkM.b);\n  if(!ea || !eb){ toast('请选择两只存活的宠物'); return; }\n  const calc = petPkCalc(ea.p, eb.p);\n  const winA = calc.winner === 'a';\n  const win = winA ? ea : eb;\n  const pct = Math.round((winA ? calc.probA : calc.probB) * 100);\n  petPkM.result = win.s.name + '的' + petKindOf(win.p.kind).name + ' 获胜！（战力 ' + calc.scoreA + ' : ' + calc.scoreB + '，胜率 ' + pct + '%）';\n  renderSheet();\n  toast(petPkM.result);\n}\n\n/* ================= 手机端后台：节假日 ================= */\nfunction renderHolidayListM(){\n  const box = $('holListM');\n  if(!box) return;\n  const list = normalizeHolidays(data && data.holidays);\n  if(!list.length){ box.innerHTML = '<div class=\"zoo-meta-m\" style=\"margin:0\">暂无节假日</div>'; return; }\n  box.innerHTML = list.map(h => '<div class=\"holiday-item-m\"><b>' + esc(h.name) + '</b><span>' + esc(h.start) + ' 至 ' + esc(h.end) + '</span><button title=\"删除\" onclick=\"mobileDeleteHoliday(\\'' + esc(h.id) + '\\')\"><svg class=\"mi\"><use href=\"#mi-x\"></use></svg></button></div>').join('');\n}\nasync function mobileSaveHolidays(list){\n  if(busy) return false;\n  busy = true;\n  try{\n    const body = await api('/api/op', { method:'POST', body: JSON.stringify({ type:'holidays', holidays:list }) });\n    applyState(Object.assign(body, { me }));\n    if($('sheet').classList.contains('show') && $('sheet').dataset.kind === 'admin') renderSheet();\n    return true;\n  }catch(err){\n    toast(err.message);\n    return false;\n  }finally{ busy = false; }\n}\nasync function mobileAddHoliday(){\n  const name = String(($('holNameM') && $('holNameM').value) || '').trim();\n  const start = String(($('holStartM') && $('holStartM').value) || '');\n  const end = String(($('holEndM') && $('holEndM').value) || '');\n  const re = /^\\d{4}-\\d{2}-\\d{2}$/;\n  if(!name){ toast('请输入节假日名称'); return; }\n  if(!re.test(start) || !re.test(end)){ toast('请选择开始和结束日期'); return; }\n  if(start > end){ toast('结束日期不能早于开始日期'); return; }\n  const list = normalizeHolidays(data.holidays).concat([{ id:newRid(), name:name, start:start, end:end }]);\n  const ok = await mobileSaveHolidays(list);\n  if(ok){\n    if($('holNameM')) $('holNameM').value = '';\n    if($('holStartM')) $('holStartM').value = '';\n    if($('holEndM')) $('holEndM').value = '';\n    toast('已添加节假日：' + name);\n  }\n}\nasync function mobileDeleteHoliday(id){\n  if(!confirm('确定删除这个节假日吗？')) return;\n  const list = normalizeHolidays(data.holidays).filter(h => String(h.id) !== String(id));\n  const ok = await mobileSaveHolidays(list);\n  if(ok) toast('已删除节假日');\n}\n\nfunction setFilter(L){ filterInitial = L; renderSheet(); }\n\nfunction askDelete(rid){\n  if(!data) return;\n  const rec = (data.records||[]).find(r => r.rid === rid);\n  if(!rec) return;\n  if(rec.kind === 'undo' || rec.kind === 'redo'){ toast('撤销/恢复记录不能删除'); return; }\n  if(rec.undone){ toast('已撤销的记录不能删除'); return; }\n  if(rec.kind === 'shop' || rec.locked){ toast(rec.kind === 'pet' ? '领养宠物的记录不能删除' : rec.kind === 'zoo' ? '动物园兑换记录不能删除' : '积分商店消费记录不能删除'); return; }\n  const isPick = rec.kind === 'pick';\n  const isNeg = !isPick && Number(rec.delta) < 0;\n  if(!isPick && !isNeg){\n    if(!confirm('删除这条记录？对应积分会一起回退。')) return;\n    doDelete(rid, '');\n    return;\n  }\n  pendingDeleteRid = rid;\n  $('pwdInput').value = '';\n  $('pwdDialog').classList.add('show');\n  setTimeout(() => $('pwdInput').focus(), 120);\n}\nfunction closePwd(){ $('pwdDialog').classList.remove('show'); pendingDeleteRid = null; }\nasync function confirmPwd(){\n  const pwd = $('pwdInput').value;\n  if(!pwd){ toast('请输入登录密码'); return; }\n  const rid = pendingDeleteRid;\n  $('pwdOk').disabled = true;\n  try{\n    await doDelete(rid, pwd);\n    closePwd();\n  }catch(err){ toast(err.message); }\n  finally{ $('pwdOk').disabled = false; }\n}\nasync function doDelete(rid, adminPassword){\n  const body = await api('/api/op', {method:'POST', body: JSON.stringify({type:'delete', rid, adminPassword})});\n  applyState(Object.assign(body, {me}));\n  toast('已删除记录');\n}\n\ndocument.addEventListener('click', e => {\n  if(!e.target.closest('.fab-wrap') && $('fabItems').classList.contains('show')) toggleFab();\n});\n\nsetInterval(() => {\n  try{\n    if(!data) return;\n    if($('sheet').classList.contains('show') && $('sheet').dataset.kind === 'zoo') renderSheet();\n    if($('petDetailDialog').classList.contains('show') && petDetailM) openPetDetailM(petDetailM.sid, petDetailM.pid);\n  }catch(e){}\n}, 10000);\nlet initRetryTimer = null;\nlet initOfflineWarned = false;\nasync function initApp(){\n  if(!token){ $('auth').classList.remove('hide'); return; }\n  if(initRetryTimer){ clearTimeout(initRetryTimer); initRetryTimer = null; }\n  $('auth').classList.add('hide'); $('app').classList.remove('hide');\n  try{\n    const meBody = await api('/api/me');\n    me = meBody; initOfflineWarned = false;\n    try{ localStorage.setItem('csm_me', JSON.stringify(me)); }catch(e){}\n    await enterApp();\n  }catch(err){\n    if(err && err.status === 401){ logout(true); return; }\n    try{ const cached = JSON.parse(localStorage.getItem('csm_me') || 'null'); if(cached && cached.name) me = cached; }catch(e){}\n    $('userName').textContent = (me && me.name) || '老师';\n    $('syncDot').classList.add('off');\n    $('syncText').textContent = '等待网络重连…';\n    if(!initOfflineWarned){ initOfflineWarned = true; toast('网络不稳定，已保留登录状态，正在重试…'); }\n    initRetryTimer = setTimeout(() => { initRetryTimer = null; if(token) initApp(); }, 4000);\n  }\n}\ninitApp();\n</script>\n</body>\n</html>\n";

const SESSION_TTL = 60 * 60 * 24 * 30;
const STATE_KEY = 'state';
const USERS_KEY = 'users';
let opChain = Promise.resolve(); // 同一 isolate 内串行处理写操作，避免连点摸头等并发覆盖

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400'
  };
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders() }
  });
}
function round1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
function now() { return Date.now(); }


/* ===== 宠物属性：不同动物好养程度不同 ===== */
const PET_ATTRS = {
  cat:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  dog:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  rabbit:{ease:'hard', hungerDecay:1.22, hpDecay:1.18, intimacyGain:0.86},
  hamster:{ease:'hard', hungerDecay:1.25, hpDecay:1.15, intimacyGain:0.85},
  panda:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  fox:{ease:'hard', hungerDecay:1.28, hpDecay:1.2, intimacyGain:0.82},
  bear:{ease:'easy', hungerDecay:0.8, hpDecay:0.78, intimacyGain:1.12},
  pig:{ease:'easy', hungerDecay:0.76, hpDecay:0.82, intimacyGain:1.15},
  koala:{ease:'hard', hungerDecay:1.3, hpDecay:1.22, intimacyGain:0.84},
  tiger:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  lion:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  monkey:{ease:'hard', hungerDecay:1.2, hpDecay:1.18, intimacyGain:0.88},
  frog:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  penguin:{ease:'easy', hungerDecay:0.8, hpDecay:0.8, intimacyGain:1.1},
  chick:{ease:'easy', hungerDecay:0.78, hpDecay:0.82, intimacyGain:1.15},
  owl:{ease:'hard', hungerDecay:1.24, hpDecay:1.2, intimacyGain:0.84},
  cow:{ease:'easy', hungerDecay:0.8, hpDecay:0.78, intimacyGain:1.1},
  sheep:{ease:'easy', hungerDecay:0.78, hpDecay:0.8, intimacyGain:1.12},
  mouse:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  whale:{ease:'easy', hungerDecay:0.78, hpDecay:0.76, intimacyGain:1.15},
  octopus:{ease:'hard', hungerDecay:1.28, hpDecay:1.25, intimacyGain:0.82},
  turtle:{ease:'easy', hungerDecay:0.75, hpDecay:0.75, intimacyGain:1.1},
  bee:{ease:'hard', hungerDecay:1.25, hpDecay:1.22, intimacyGain:0.84},
  butterfly:{ease:'hard', hungerDecay:1.3, hpDecay:1.26, intimacyGain:0.8},
  fish:{ease:'easy', hungerDecay:0.8, hpDecay:0.76, intimacyGain:1.12},
  snail:{ease:'easy', hungerDecay:0.76, hpDecay:0.78, intimacyGain:1.15},
  crab:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1},
  unicorn:{ease:'hard', hungerDecay:1.26, hpDecay:1.22, intimacyGain:0.85},
  dragon:{ease:'hard', hungerDecay:1.3, hpDecay:1.26, intimacyGain:0.82},
  dino:{ease:'normal', hungerDecay:1, hpDecay:1, intimacyGain:1}
};
const PET_EASE_TEXT = { easy:'好养', normal:'一般', hard:'难养' };
function petAttrOf(kind){
  return PET_ATTRS[String(kind || '')] || PET_ATTRS.cat;
}
function petTraitText(kind){
  const a = petAttrOf(kind);
  const food = a.hungerDecay <= 0.85 ? '小' : a.hungerDecay >= 1.15 ? '大' : '中';
  const body = a.hpDecay <= 0.85 ? '强' : a.hpDecay >= 1.15 ? '弱' : '中';
  const bond = a.intimacyGain >= 1.1 ? '高' : a.intimacyGain <= 0.9 ? '低' : '中';
  return { easeKey:a.ease, ease:PET_EASE_TEXT[a.ease] || '一般', food:food, body:body, bond:bond };
}

/* ===== 节假日 / 宠物有效时钟 ===== */
/* 周末与老师在后台配置的节假日期间，宠物饥饿、生命、生病、死亡冷却与玩具亲密计时全部暂停 */
function normalizeHolidays(raw){
  if(!Array.isArray(raw)) return [];
  const re = /^\d{4}-\d{2}-\d{2}$/;
  const validDate = s => {
    if(!re.test(s)) return false;
    const d = new Date(s + 'T00:00:00Z');
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  };
  const out = [];
  raw.slice(0, 80).forEach((h, i) => {
    if(!h || typeof h !== 'object') return;
    let start = String(h.start || '').slice(0, 10);
    let end = String(h.end || start).slice(0, 10);
    if(!validDate(start) || !validDate(end)) return;
    if(end < start){ const tmp = start; start = end; end = tmp; }
    const name = String(h.name || '假期').trim().slice(0, 20) || '假期';
    out.push({ id: String(h.id || ('h' + (i + 1))).slice(0, 40), name: name, start: start, end: end });
  });
  out.sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  return out;
}
let PET_HOLIDAYS = [];
function petHolidayList(){
  return Array.isArray(PET_HOLIDAYS) ? PET_HOLIDAYS : [];
}
function petDayKey(ms){
  const d = new Date((Number(ms) || 0) + 8 * 3600 * 1000);
  const p = v => String(v).padStart(2, '0');
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}
function petIsRestDay(ms, holidays){
  const d = new Date((Number(ms) || 0) + 8 * 3600 * 1000);
  const dow = d.getUTCDay();
  if(dow === 0 || dow === 6) return true;
  const key = petDayKey(ms);
  const list = holidays || [];
  for(let i = 0; i < list.length; i++){
    const h = list[i];
    if(h && key >= h.start && key <= h.end) return true;
  }
  return false;
}
/* 统计 [from, to) 内计入宠物成长的有效毫秒数（中国时区 UTC+8 的周末与节假日不算） */
function petActiveMs(from, to, holidays){
  from = Number(from) || 0; to = Number(to) || 0;
  if(!(to > from)) return 0;
  const shift = 8 * 3600 * 1000;
  let cur = from, total = 0, guard = 0;
  while(cur < to && guard++ < 20000){
    const shifted = cur + shift;
    const dayEnd = (Math.floor(shifted / 86400000) + 1) * 86400000 - shift;
    const segEnd = Math.min(to, dayEnd);
    if(segEnd <= cur){ cur = Math.max(cur + 1, dayEnd); continue; }
    if(!petIsRestDay(cur, holidays)) total += segEnd - cur;
    cur = segEnd;
  }
  return total;
}
/* 从真实时间 from 起，向后数 activeMs 有效毫秒，返回对应的真实时间戳 */
function petAddActiveMs(from, activeMs, holidays){
  let cur = Number(from) || 0;
  let left = Math.max(0, Number(activeMs) || 0);
  if(!(left > 0)) return cur;
  const shift = 8 * 3600 * 1000;
  let guard = 0;
  while(left > 1e-6 && guard++ < 20000){
    const shifted = cur + shift;
    const dayEnd = (Math.floor(shifted / 86400000) + 1) * 86400000 - shift;
    if(petIsRestDay(cur, holidays)){
      cur = Math.max(cur + 1, dayEnd);
      continue;
    }
    const avail = Math.max(0, dayEnd - cur);
    if(avail <= 0){ cur = Math.max(cur + 1, dayEnd); continue; }
    if(left <= avail) return cur + left;
    left -= avail;
    cur = dayEnd;
  }
  return cur;
}

/* ===== 宠物养成引擎（电脑端 / 云端 Worker / 手机端共用同一套规则） =====
 * 生命值 hp：生病后持续下降（每 hpMin 分钟掉 1 点，亲密越高掉得越慢，整条生命值约 33~133 有效小时耗尽）；
 *           生命值归零立即死亡（不再等待生病死亡倒计时）。
 * 饥饿值 hunger：喂食（加分）后 30 分钟（有效时间）开始下降；亲密值越高掉得越慢。
 * 亲密值 intimacy：加分 +(分值×2，最少 1，最多 20)；越高饥饿 / 生命掉得越慢；玩具每小时 +1。
 * 加分 = 喂食：所有存活的宠物都吃饱、心情变开心，生病也会痊愈；有食物槽时还会存粮。
 * 扣分 = 伤心：亲密下降；未喂食期间累计扣分满 10 分 → 生病。
 * 年龄：每只宠物记录出生时间 bornAt，按有效时间依次经历 幼年 → 成年 → 中年 → 老年 → 离世；
 *       图标随成长先变大，进入老年后逐渐变小；自然寿命 20 个有效天。
 * 死亡：生命值归零或自然寿终时立即死亡；死亡后可以直接重新领养（更换宠物后的 3 天购买冷却仍保留）。
 * 领养扣 15 积分，积分不够可以扣成负数。
 * 周末、周日与后台配置的节假日：以上计时全部暂停。
 */
var PET_ADOPT_COST = 15;
var PET_MAX = 100;
var PET_BUY_COOLDOWN = 3 * 24 * 3600 * 1000;
var PET_REPLACE_COST = 5;
var PET_ABANDON_COST = 2;
var PET_DAY_MS = 24 * 3600 * 1000;
var PET_STAGES = [
  { id:'baby', name:'幼年', until: 2 * PET_DAY_MS, scaleFrom: 0.56, scaleTo: 0.72 },
  { id:'adult', name:'成年', until: 7 * PET_DAY_MS, scaleFrom: 0.74, scaleTo: 0.86 },
  { id:'middle', name:'中年', until: 13 * PET_DAY_MS, scaleFrom: 0.88, scaleTo: 1.00 },
  { id:'old', name:'老年', until: 20 * PET_DAY_MS, scaleFrom: 1.00, scaleTo: 0.60 }
];
var PET_LIFESPAN_MS = PET_STAGES[PET_STAGES.length - 1].until;
var PET_HUNGER_GRACE = 30 * 60 * 1000;
var PET_SAD_SICK_POINTS = 10;
var PET_ENHANCE_MAX = 30;
var PET_ENHANCE_STEP = 5;
var PET_TROUGH_CAP = 50;
var PET_TROUGH_PER_POINT = 5;
var PET_TROUGH_LOW = 25;
var PET_TROUGH_GOAL = 60;
var PET_TROUGH_RESTORE = 2;
var PET_TOY_PER_HOUR = 1;
var PET_ARMOR_FACTOR = 1.33;
var PET_SHOP_ITEMS = [
  { id:'medicine', name:'强化药水', icon:'💊', price:4, desc:'治愈生病，生命 +30，强化 +5（最高 30）' },
  { id:'armor', name:'盔甲', icon:'🛡️', price:6, desc:'生命消耗 -25%，PK 战力 +15' },
  { id:'toy', name:'玩具', icon:'🧸', price:4, desc:'每小时亲密 +1' },
  { id:'trough', name:'食物槽', icon:'🥣', price:5, desc:'加分时存粮（每分 +5），饥饿低于 25 自动吃' }
];
var PET_SHOP_MAP = {};
PET_SHOP_ITEMS.forEach(it => { PET_SHOP_MAP[it.id] = it; });

function petNum(v, d){
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
}
function petClamp(v, a, b){ return Math.max(a, Math.min(b, v)); }
function petRound1(v){ return Math.round(v * 10) / 10; }
function petEquipOf(p){
  const e = p && p.equip && typeof p.equip === 'object' ? p.equip : {};
  return { armor: !!e.armor, toy: !!e.toy, trough: !!e.trough };
}
function petEquipText(p){
  const parts = [];
  if(p && p.enhance > 0) parts.push('强化 +' + p.enhance);
  if(p && p.equip && p.equip.armor) parts.push('盔甲');
  if(p && p.equip && p.equip.toy) parts.push('玩具');
  if(p && p.equip && p.equip.trough) parts.push('食物槽 ' + Math.round(petNum(p.troughFood, 0)) + '/' + PET_TROUGH_CAP);
  return parts.join(' · ');
}

/* 出生时间：旧数据没有 bornAt 时按 adoptedAt / lastTickAt 回退，避免升级后老宠物直接老死 */
function petBornAt(p){
  const b = petNum(p && p.bornAt, 0);
  if(b > 0) return b;
  const a = petNum(p && p.adoptedAt, 0);
  const t = petNum(p && p.lastTickAt, 0);
  return Math.max(0, Math.max(t, a) || a);
}
/* 年龄与成长阶段：按有效时间（周末 / 节假日暂停）推进，图标缩放先变大、老年后再变小 */
function petAgeInfo(p, now){
  const t = Number(now) || Date.now();
  const bornAt = petBornAt(p);
  const ageMs = bornAt > 0 ? Math.max(0, petActiveMs(bornAt, t, petHolidayList())) : 0;
  let idx = PET_STAGES.length - 1;
  for(let i = 0; i < PET_STAGES.length; i++){
    if(ageMs < PET_STAGES[i].until){ idx = i; break; }
  }
  const stage = PET_STAGES[idx];
  const prevUntil = idx > 0 ? PET_STAGES[idx - 1].until : 0;
  const span = Math.max(1, stage.until - prevUntil);
  const progress = Math.max(0, Math.min(1, (ageMs - prevUntil) / span));
  const rawScale = stage.scaleFrom + (stage.scaleTo - stage.scaleFrom) * progress;
  const dead = !!(p && p.dead);
  return {
    stage: stage.id, name: stage.name, index: idx,
    bornAt: bornAt, ageMs: ageMs, progress: progress,
    remainMs: Math.max(0, stage.until - ageMs),
    toNextMs: Math.max(0, stage.until - ageMs),
    toDeathMs: Math.max(0, PET_LIFESPAN_MS - ageMs),
    scale: dead ? Math.max(0.5, Math.min(rawScale, 0.6)) : rawScale,
    dead: dead
  };
}
function petStageName(p, now){ return petAgeInfo(p, now).name; }
function petIconScale(p, now){ return petAgeInfo(p, now).scale; }
function petIconSize(p, base, now){
  const b = Number(base) || 24;
  return Math.max(10, Math.round(b * petIconScale(p, now)));
}
function petSvgFor(p, base, now){
  return petSvg(p && p.kind, petIconSize(p, base, now === undefined ? nowMs() : now));
}
function petBirthText(p){
  const ms = petBornAt(p);
  if(!(ms > 0)) return '未知';
  const d = new Date(ms + 8 * 3600 * 1000);
  const p2 = n => (n < 10 ? '0' : '') + n;
  return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate());
}
function petFormatAge(ms){
  const totalMin = Math.max(0, Math.floor((Number(ms) || 0) / 60000));
  if(totalMin < 1) return '不到 1 分钟';
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if(d > 0) return d + ' 天 ' + h + ' 小时';
  if(h > 0) return h + ' 小时 ' + m + ' 分钟';
  return m + ' 分钟';
}
function petAgeLineHTML(p, now){
  const age = petAgeInfo(p, now);
  const birth = petBirthText(p);
  if(p && p.dead) return '<div class="pet-age-line">出生 ' + esc(birth) + ' · ' + esc(age.name) + ' · 已离开</div>';
  const nextName = age.index < PET_STAGES.length - 1 ? PET_STAGES[age.index + 1].name : '自然离世';
  return '<div class="pet-age-line">出生 ' + esc(birth) + ' · <b>' + esc(age.name) + '</b> · 已出生 ' + esc(petFormatAge(age.ageMs)) + ' · 距' + esc(nextName) + ' ' + esc(petFormatAge(age.toNextMs)) + '</div>';
}

function normalizePet(p){
  if(!p || typeof p !== 'object') return null;
  const adoptedAt = petNum(p.adoptedAt, 0) || 0;
  return {
    id: String(p.id || ('p' + adoptedAt)),
    kind: String(p.kind || 'cat'),
    name: String(p.name || '').slice(0, 12),
    adoptedAt: adoptedAt,
    bornAt: petNum(p.bornAt, 0),
    lastFedAt: petNum(p.lastFedAt, adoptedAt) || adoptedAt,
    lastPetAt: petNum(p.lastPetAt, 0),
    lastTickAt: petNum(p.lastTickAt, adoptedAt) || adoptedAt,
    hp: petClamp(petRound1(petNum(p.hp, 100)), 0, 100),
    hunger: petClamp(petRound1(petNum(p.hunger, 100)), 0, 100),
    intimacy: petClamp(petRound1(petNum(p.intimacy, 0)), 0, 100),
    mood: (p.mood === 'sad') ? 'sad' : 'happy',
    sadPoints: petNum(p.sadPoints, 0),
    sick: !!p.sick,
    sickAt: petNum(p.sickAt, 0),
    dead: !!p.dead,
    deadAt: petNum(p.deadAt, 0),
    enhance: petClamp(Math.floor(petNum(p.enhance, 0)), 0, PET_ENHANCE_MAX),
    equip: petEquipOf(p),
    troughFood: petClamp(Math.round(petNum(p.troughFood, 0)), 0, PET_TROUGH_CAP),
    toyClock: Math.max(0, petNum(p.toyClock, 0))
  };
}
function normalizePets(arr){
  return Array.isArray(arr) ? arr.map(normalizePet).filter(Boolean) : [];
}

/* 纯函数：按有效经过时间推进一只宠物的饥饿 / 生命 / 生病 / 年龄 / 死亡（不修改原对象） */
function evolvePet(p, now){
  const q = normalizePet(p);
  if(!q) return null;
  /* 旧数据没有 bornAt：按已同步的 lastTickAt / adoptedAt 作为成长起点，不会直接按很久以前领养时间老死 */
  if(!(petNum(q.bornAt, 0) > 0)) q.bornAt = Math.max(petNum(q.lastTickAt, 0), petNum(q.adoptedAt, 0)) || now;
  if(q.dead) return q;
  /* 生命值已经为 0 的宠物直接死亡，不等待任何倒计时 */
  if(petNum(q.hp, 100) <= 0){
    q.dead = true;
    q.deadAt = petNum(q.deadAt, 0) || petNum(q.sickAt, 0) || petNum(q.lastTickAt, 0) || now;
    q.hp = 0; q.sick = false; q.sickAt = 0;
    return q;
  }
  const holidays = petHolidayList();
  /* 寿终时刻先算出，但不提前返回：先模拟饥饿/生病/生命值，最后与 20 个有效天的自然寿终取更早的时间，
     避免长期离线生病的宠物把死亡时间误记为寿终时刻（生命值先归零就是那时死亡）。 */
  const ageActive = petActiveMs(q.bornAt, now, holidays);
  const oldAgeDeathAt = ageActive >= PET_LIFESPAN_MS - 1e-6 ? (petAddActiveMs(q.bornAt, PET_LIFESPAN_MS, holidays) || now) : 0;
  const t = Math.max(petNum(q.lastTickAt, 0), petNum(q.adoptedAt, 0));
  if(!(now > t)){
    if(oldAgeDeathAt){
      q.dead = true; q.deadAt = oldAgeDeathAt; q.hp = 0; q.sick = false; q.sickAt = 0;
    }
    return q;
  }
  const A = petActiveMs(t, now, holidays);
  if(A <= 1e-6){
    q.lastTickAt = now;
    if(oldAgeDeathAt){
      q.dead = true; q.deadAt = oldAgeDeathAt; q.hp = 0; q.sick = false; q.sickAt = 0;
    }
    return q;
  }
  const intimacy = petClamp(petNum(q.intimacy, 0), 0, 100);
  const petAttr = petAttrOf(q.kind);
  const hungMin = (6 + 18 * intimacy / 100) / petAttr.hungerDecay;
  const hpMin = ((20 + 60 * intimacy / 100) / petAttr.hpDecay) * ((q.equip && q.equip.armor) ? PET_ARMOR_FACTOR : 1);
  const lastFed = Math.min(t, petNum(q.lastFedAt, t) || t);
  const activeSinceFedAtTick = petActiveMs(lastFed, t, holidays);
  const graceLeft = Math.max(0, PET_HUNGER_GRACE - activeSinceFedAtTick);
  const decayActive = Math.max(0, A - graceLeft);

  let hunger = petClamp(petNum(q.hunger, 0), 0, 100);
  let hp = petClamp(petNum(q.hp, 100), 0, 100);
  let sick = !!q.sick;
  let sickAt = petNum(q.sickAt, 0);
  let troughFood = petClamp(Math.round(petNum(q.troughFood, 0)), 0, PET_TROUGH_CAP);
  let toyClock = Math.max(0, petNum(q.toyClock, 0));
  let intimacyOut = intimacy;

  /* 玩具：按有效时间累计，满 1 小时加 1 点亲密 */
  if(q.equip && q.equip.toy){
    const prog = toyClock + A;
    const gainHours = Math.floor(prog / 3600000);
    if(gainHours > 0) intimacyOut = Math.min(100, petRound1(intimacyOut + gainHours * PET_TOY_PER_HOUR));
    toyClock = prog % 3600000;
  }else{
    toyClock = 0;
  }

  /* 食物槽：进入新 tick 时如果饥饿已经很低，先自动吃粮 */
  if(q.equip && q.equip.trough && troughFood > 0 && hunger <= PET_TROUGH_LOW + 1e-9){
    const needUnits = Math.max(1, Math.ceil((PET_TROUGH_GOAL - hunger) / PET_TROUGH_RESTORE));
    const eat = Math.min(troughFood, needUnits);
    if(eat > 0){
      troughFood -= eat;
      hunger = Math.min(100, hunger + eat * PET_TROUGH_RESTORE);
    }
  }
  let zeroReached = hunger <= 0;
  let zeroReal = 0;
  let hpZeroReal = 0;
  const hpAtStart = hp;
  if(zeroReached){
    zeroReal = t;
  }else if(decayActive > 0){
    const foodRate = 1 / (hungMin * 60000);
    let rem = decayActive;
    let simPos = 0;
    let guard = 0;
    while(rem > 1e-6 && hunger > 1e-9 && guard++ < 2000){
      const canTrough = !!(q.equip && q.equip.trough && troughFood > 0);
      if(canTrough && hunger <= PET_TROUGH_LOW + 1e-9){
        const needUnits = Math.max(1, Math.ceil((PET_TROUGH_GOAL - hunger) / PET_TROUGH_RESTORE));
        const eat = Math.min(troughFood, needUnits);
        if(eat > 0){
          troughFood -= eat;
          hunger = Math.min(100, hunger + eat * PET_TROUGH_RESTORE);
          continue;
        }
      }
      const target = (canTrough && hunger > PET_TROUGH_LOW) ? PET_TROUGH_LOW : 0;
      const tNeed = (hunger - target) / foodRate;
      if(rem < tNeed - 1e-9){
        hunger = Math.max(0, hunger - rem * foodRate);
        simPos += rem;
        rem = 0;
        if(hunger <= 1e-9){ hunger = 0; zeroReached = true; zeroReal = petAddActiveMs(t, graceLeft + simPos, holidays) || now; }
        break;
      }
      hunger = target;
      rem = Math.max(0, rem - tNeed);
      simPos += tNeed;
      if(target <= 0){
        hunger = 0;
        zeroReached = true;
        zeroReal = petAddActiveMs(t, graceLeft + simPos, holidays) || now;
        break;
      }
      /* 到达食物槽阈值：下一轮循环自动吃粮；若刚好没剩余时间，等下一次 tick 再吃 */
    }
    if(hunger <= 1e-9 && !zeroReached){
      zeroReached = true;
      zeroReal = petAddActiveMs(t, graceLeft + simPos, holidays) || now;
    }
  }

  if(zeroReached && !sick){ sick = true; sickAt = zeroReal || t; }
  /* 生病（饥饿归零或扣分满 10 分）后生命值持续下降，不再按生病时长单独判死 */
  if(sick && hp > 0){
    const hpFrom = Math.max(t, Math.min(now, sickAt || t));
    if(now > hpFrom){
      const hpActive = petActiveMs(hpFrom, now, holidays);
      if(hpActive > 0){
        const hpRate = 1 / (hpMin * 60000);
        hp = Math.max(0, hp - hpActive * hpRate);
        if(hp <= 0){
          hpZeroReal = petAddActiveMs(hpFrom, hpAtStart * hpMin * 60000, holidays) || now;
        }
      }
    }
  }
  let deadAtOut = 0;
  if(hp <= 0){
    deadAtOut = hpZeroReal || (sick ? (sickAt || t) : now) || now;
  }
  /* 自然寿终：满 20 个有效天时生命值归零并立即死亡（如果生命值更早归零，取更早的时间） */
  if(oldAgeDeathAt){
    if(!deadAtOut || oldAgeDeathAt < deadAtOut) deadAtOut = oldAgeDeathAt;
  }
  if(deadAtOut > 0){
    q.dead = true;
    q.deadAt = deadAtOut;
    hp = 0; sick = false;
  }
  q.hunger = petRound1(petClamp(hunger, 0, 100));
  q.hp = petRound1(petClamp(hp, 0, 100));
  q.sick = sick;
  q.sickAt = sick ? sickAt : 0;
  q.intimacy = petRound1(petClamp(intimacyOut, 0, 100));
  q.troughFood = troughFood;
  q.toyClock = toyClock;
  q.lastTickAt = now;
  return q;
}

/* 加分 = 喂食：所有存活宠物都吃饱、开心、病愈；有食物槽的宠物还会存粮 */
function feedPets(stu, delta, now){
  const list = normalizePets(stu.pets);
  const d = Math.max(0, Number(delta) || 0);
  stu.pets = list.map(p => {
    const q = evolvePet(p, now);
    if(q.dead) return q;
    if(q.equip && q.equip.trough && q.troughFood < PET_TROUGH_CAP){
      const add = Math.max(1, Math.round(d * PET_TROUGH_PER_POINT));
      q.troughFood = Math.min(PET_TROUGH_CAP, q.troughFood + add);
    }
    q.hunger = Math.min(100, petRound1(q.hunger + 10 + Math.min(30, d * 2)));
    q.hp = Math.min(100, petRound1(q.hp + Math.max(2, Math.min(20, d))));
    q.intimacy = Math.min(100, petRound1(q.intimacy + Math.max(1, Math.min(20, d * 2)) * petAttrOf(q.kind).intimacyGain));
    if(q.mood !== 'happy' || q.sick) q.mood = 'happy';
    q.sadPoints = 0;
    q.sick = false; q.sickAt = 0;
    q.lastFedAt = now;
    return q;
  });
  return stu.pets;
}

/* 扣分 = 伤心：亲密下降；未喂食期间累计扣分满 10 分就会生病 */
function saddenPets(stu, delta, now){
  const list = normalizePets(stu.pets);
  const d = Math.abs(Number(delta) || 0);
  stu.pets = list.map(p => {
    const q = evolvePet(p, now);
    if(q.dead) return q;
    q.mood = 'sad';
    q.sadPoints = petNum(q.sadPoints, 0) + d;
    q.intimacy = Math.max(0, petRound1(q.intimacy - Math.min(10, 1 + d)));
    if(q.sadPoints >= PET_SAD_SICK_POINTS && !q.sick){ q.sick = true; q.sickAt = now; }
    return q;
  });
  return stu.pets;
}

/* 冷却：生老病死的宠物可以直接重新领养；花 5 积分更换宠物后 3 天内不能再买宠物 */
function petAdoptBlock(stu, now){
  const buyUntil = petNum(stu && stu.petBuyBlockUntil, 0);
  if(now < buyUntil) return { blocked:true, reason:'buy', until:buyUntil, remainMs:buyUntil - now };
  return { blocked:false, reason:'', until:0, remainMs:0 };
}
function petFormatRemain(ms){
  const totalMin = Math.max(1, Math.ceil(ms / 60000));
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if(d > 0) return d + ' 天 ' + h + ' 小时';
  if(h > 0) return h + ' 小时 ' + m + ' 分钟';
  return m + ' 分钟';
}

/* 每位学生只有第一次领养免费；之后即使宠物离世或被舍弃，再领养都要按价格扣分 */
function petAdoptCountOf(stu){
  const list = normalizePets(stu && stu.pets);
  return Math.max(Math.floor(petNum(stu && stu.petAdoptCount, 0)), list.length > 0 ? 1 : 0);
}
function petFirstFreeUsed(stu){ return petAdoptCountOf(stu) > 0; }

/* 领养：扣 15 分（不够扣成负数）；冷却中拒绝 */
function adoptPetForStudent(stu, kind, now, makeId, cost){
  const block = petAdoptBlock(stu, now);
  if(block.blocked) return { ok:false, error:'更换宠物后要过 3 天才能再买宠物（还剩 ' + petFormatRemain(block.remainMs) + '）' };
  const list = normalizePets(stu.pets);
  const fallback = (typeof cost === 'number' && isFinite(cost)) ? Math.max(0, Math.round(cost)) : PET_ADOPT_COST;
  const prevCount = petAdoptCountOf(stu);
  const firstFree = prevCount === 0;
  const price = firstFree ? 0 : fallback;
  const pet = normalizePet({
    id:'p' + now.toString(36) + (makeId ? makeId() : Math.random().toString(36).slice(2, 7)),
    kind:String(kind || 'cat'),
    name:'',
    adoptedAt:now, bornAt:now, lastFedAt:now, lastPetAt:0, lastTickAt:now,
    hp:100, hunger:100, intimacy:0, mood:'happy', sadPoints:0,
    sick:false, sickAt:0, dead:false, deadAt:0
  });
  stu.pets = list.concat([pet]);
  stu.petAdoptCount = prevCount + 1;
  stu.score = petRound1(petNum(stu.score, 0) - price);
  return { ok:true, pet:pet, cost:price, free:firstFree };
}

/* 花 5 积分更换已有宠物，之后 3 天内不能买宠物 */
function petReplaceForStudent(stu, petId, newKind, now){
  const list = normalizePets(stu.pets);
  const target = list.find(p => String(p.id) === String(petId));
  if(!target) return { ok:false, error:'没有找到这只宠物' };
  if(target.dead) return { ok:false, error:'这只宠物已经离开了' };
  const kind = String(newKind || '');
  if(!PET_ATTRS[kind]) return { ok:false, error:'宠物种类不正确' };
  if(kind === target.kind) return { ok:false, error:'已经是这种宠物' };
  const oldKind = target.kind;
  target.kind = kind;
  stu.pets = list;
  stu.score = petRound1(petNum(stu.score, 0) - PET_REPLACE_COST);
  stu.petBuyBlockUntil = Math.max(petNum(stu.petBuyBlockUntil, 0), now + PET_BUY_COOLDOWN);
  return { ok:true, pet:target, oldKind:oldKind, cost:PET_REPLACE_COST, blockUntil:stu.petBuyBlockUntil };
}

/* 花 2 积分舍弃已有宠物：移除宠物，保留历史领养次数（之后领养不再免费） */
function petAbandonForStudent(stu, petId, now, classZoo){
  const list = normalizePets(stu.pets);
  const idx = list.findIndex(p => String(p.id) === String(petId));
  if(idx < 0) return { ok:false, error:'没有找到这只宠物' };
  const target = list[idx];
  if(target.dead) return { ok:false, error:'这只宠物已经离开了' };
  const oldKind = target.kind;
  const hadCount = petAdoptCountOf(stu);
  list.splice(idx, 1);
  stu.petAdoptCount = Math.max(1, hadCount);
  stu.pets = list;
  stu.score = petRound1(petNum(stu.score, 0) - PET_ABANDON_COST);
  if(classZoo && Array.isArray(classZoo.items)){
    classZoo.items = classZoo.items.filter(it => !(it && String(it.ownerId) === String(stu.id) && String(it.petId) === String(petId)));
  }
  return { ok:true, pet:target, oldKind:oldKind, cost:PET_ABANDON_COST };
}

/* 宠物商店：用学生积分兑换道具 */
function petShopBuy(stu, petId, itemId, now){
  const item = PET_SHOP_MAP[String(itemId || '')];
  if(!item) return { ok:false, error:'道具不存在' };
  const list = normalizePets(stu.pets);
  const idx = list.findIndex(p => String(p.id) === String(petId));
  if(idx < 0) return { ok:false, error:'没有找到这只宠物' };
  const q = evolvePet(list[idx], now);
  if(q.dead) return { ok:false, error:'这只宠物已经离开了' };
  if(petNum(stu.score, 0) < item.price) return { ok:false, error:'积分不足，需要 ' + item.price + ' 分' };
  if(item.id === 'medicine'){
    if(q.enhance >= PET_ENHANCE_MAX && q.hp >= 100 && !q.sick) return { ok:false, error:'强化已满，生命也满了' };
    q.enhance = Math.min(PET_ENHANCE_MAX, q.enhance + PET_ENHANCE_STEP);
    q.hp = Math.min(100, petRound1(q.hp + 30));
    q.sick = false; q.sickAt = 0;
    if(q.mood === 'sad') q.mood = 'happy';
  }else if(item.id === 'armor'){
    if(q.equip.armor) return { ok:false, error:'已经装备盔甲' };
    q.equip.armor = true;
  }else if(item.id === 'toy'){
    if(q.equip.toy) return { ok:false, error:'已经有玩具了' };
    q.equip.toy = true;
    q.toyClock = 0;
  }else if(item.id === 'trough'){
    if(q.equip.trough) return { ok:false, error:'已经有食物槽了' };
    q.equip.trough = true;
    q.troughFood = petClamp(Math.round(petNum(q.troughFood, 0)), 0, PET_TROUGH_CAP);
  }
  list[idx] = q;
  stu.pets = list;
  stu.score = petRound1(petNum(stu.score, 0) - item.price);
  return { ok:true, pet:q, cost:item.price, item:item };
}

/* 宠物 PK：按属性、强化、盔甲、亲密与状态算战力，强的一方胜率高，弱的一方仍有 10% 机会 */
function petPkScore(p){
  if(!p || p.dead) return 0;
  const tr = petTraitText(p.kind);
  let score = (tr.body === '强' ? 30 : tr.body === '弱' ? 10 : 20)
    + (tr.food === '小' ? 20 : tr.food === '大' ? 10 : 15)
    + (tr.bond === '高' ? 20 : tr.bond === '低' ? 10 : 15);
  score += petClamp(petNum(p.enhance, 0), 0, PET_ENHANCE_MAX) * 0.6;
  if(p.equip && p.equip.armor) score += 15;
  score += petClamp(petNum(p.intimacy, 0), 0, 100) * 0.1;
  score += petClamp(petNum(p.hp, 0), 0, 100) * 0.05;
  score += petClamp(petNum(p.hunger, 0), 0, 100) * 0.02;
  return Math.round(score * 10) / 10;
}
function petPkCalc(a, b, rng){
  const sa = petPkScore(a), sb = petPkScore(b);
  let pa = 1 / (1 + Math.pow(10, (sb - sa) / 18));
  pa = Math.round(petClamp(pa, 0.1, 0.9) * 1000) / 1000;
  const r = (typeof rng === 'function' ? rng() : Math.random());
  return { scoreA: sa, scoreB: sb, probA: pa, probB: Math.round((1 - pa) * 1000) / 1000, winner: (r < pa) ? 'a' : 'b', roll: r };
}

/* ===== 动物园（电脑端 / 云端 Worker / 手机端共用规则，2.18.0） =====
 * 宠物可送进全班共用的动物园；每分钟有 1 位人机游客参观并积攒金币进度。
 * 普通同学：每 3 小时（180 分钟）1 枚金币（每分钟 1/180 枚）。
 * 班级积分前 N 名（默认 6，0 表示不限制）：宠物也能送进动物园，但收益较慢，
 * 每 7 小时（420 分钟）1 枚金币（每分钟 1/420 枚）。
 * 小数进度用 1260 份进度单位记录（180 与 420 的最小公倍数）：
 * 普通每分钟 +7 单位，较慢每分钟 +3 单位；名次变化时已有进度保留。
 */
const ZOO_NORMAL_PERIOD_MS = 3 * 60 * 60 * 1000;
const ZOO_SLOW_PERIOD_MS = 7 * 60 * 60 * 1000;
const ZOO_COIN_PERIOD_MS = ZOO_NORMAL_PERIOD_MS;
const ZOO_MINUTE_MS = 60 * 1000;
const ZOO_MINUTES_PER_COIN = ZOO_NORMAL_PERIOD_MS / ZOO_MINUTE_MS;
const ZOO_SLOW_MINUTES_PER_COIN = ZOO_SLOW_PERIOD_MS / ZOO_MINUTE_MS;
const ZOO_PROGRESS_UNITS = 1260;
const ZOO_UNITS_PER_MINUTE = ZOO_PROGRESS_UNITS / ZOO_MINUTES_PER_COIN;
const ZOO_SLOW_UNITS_PER_MINUTE = ZOO_PROGRESS_UNITS / ZOO_SLOW_MINUTES_PER_COIN;
const ZOO_VISITOR_PER_MINUTE = 1;
const ZOO_COIN_MAX = 999999;
function zooKeyOf(ownerId, petId){ return String(ownerId) + '|' + String(petId); }
function normalizeZooTopLimit(v){
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 ? Math.min(999, n) : 6;
}
/* 与排行榜一致的排序：积分高的在前，同分按姓名（再按学号）排，保证“前 N 名”和排行榜一致 */
function zooRankedStudents(students){
  return (Array.isArray(students) ? students : []).slice().sort((a, b) => {
    const ds = petNum(b && b.score, 0) - petNum(a && a.score, 0);
    if(ds) return ds;
    const nc = String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'zh-Hans-CN');
    if(nc) return nc;
    return String((a && a.id) == null ? '' : a.id).localeCompare(String((b && b.id) == null ? '' : b.id));
  });
}
/* 前 N 名学生名次表：ownerId -> { slow:true, rank, limit, name } */
function zooTopRankMap(students, limit){
  const lim = normalizeZooTopLimit(limit);
  const map = Object.create(null);
  if(lim <= 0) return map;
  const list = zooRankedStudents(students);
  list.slice(0, Math.min(lim, list.length)).forEach((s, idx) => {
    map[String(s.id)] = { slow:true, rank:idx + 1, limit:lim, name:String((s && s.name) || '该同学') };
  });
  return map;
}
function zooRankInfo(students, ownerId, limit){
  const lim = normalizeZooTopLimit(limit);
  if(lim <= 0) return { slow:false, rank:0, limit:0, name:'' };
  const map = zooTopRankMap(students, lim);
  const hit = map[String(ownerId)];
  if(hit) return hit;
  const list = zooRankedStudents(students);
  const idx = list.findIndex(s => String(s.id) === String(ownerId));
  return {
    slow:false,
    rank: idx >= 0 ? idx + 1 : 0,
    limit: lim,
    name: idx >= 0 ? String((list[idx] && list[idx].name) || '该同学') : ''
  };
}
function zooIsSlowOwner(students, ownerId, topLimit){
  return !!zooRankInfo(students, ownerId, topLimit).slow;
}
function zooSlowTip(info){
  if(!info || !info.slow) return '';
  return '班级积分前 ' + info.limit + ' 名（' + info.name + ' 目前第 ' + info.rank + ' 名）的宠物可以进动物园，但收益较慢：每 7 小时 1 枚金币（普通为每 3 小时 1 枚）';
}
function zooRateLabel(slow){ return slow ? '收益较慢 · 每 7 小时 1 枚金币' : '普通收益 · 每 3 小时 1 枚金币'; }
/* 进度单位（0–1259）：优先读取新字段 coinUnits，旧数据按原 180 分钟制 coinMin 无损换算 */
function zooUnitsOf(it){
  if(it && it.coinUnits !== undefined && it.coinUnits !== null && it.coinUnits !== ''){
    const u = Number(it.coinUnits);
    if(Number.isFinite(u)) return ((Math.floor(u) % ZOO_PROGRESS_UNITS) + ZOO_PROGRESS_UNITS) % ZOO_PROGRESS_UNITS;
  }
  const cm = Math.max(0, Math.floor(petNum(it && it.coinMin, 0)));
  return ((cm * ZOO_UNITS_PER_MINUTE) % ZOO_PROGRESS_UNITS + ZOO_PROGRESS_UNITS) % ZOO_PROGRESS_UNITS;
}
function emptyZoo(){ return { items: [] }; }
function normalizeZoo(raw){
  const z = emptyZoo();
  const src = raw && typeof raw === 'object' ? raw : {};
  const arr = Array.isArray(src.items) ? src.items : (Array.isArray(src) ? src : []);
  const seen = new Set();
  arr.forEach(it => {
    if(!it || typeof it !== 'object') return;
    const ownerId = String(it.ownerId == null ? '' : it.ownerId).trim();
    const petId = String(it.petId == null ? '' : it.petId).trim();
    if(!ownerId || !petId) return;
    const key = zooKeyOf(ownerId, petId);
    if(seen.has(key)) return;
    seen.add(key);
    const since = Math.max(0, Math.floor(petNum(it.since, 0)));
    const lastTickAt = Math.max(since, Math.floor(petNum(it.lastTickAt, since) || since));
    const coins = Math.max(0, Math.floor(petNum(it.coins, 0)));
    const coinUnits = zooUnitsOf(it);
    const coinMin = Math.floor(coinUnits / ZOO_UNITS_PER_MINUTE);
    const visits = Math.max(0, Math.floor(petNum(it.visits, 0)));
    z.items.push({ ownerId: ownerId, petId: petId, since: since, lastTickAt: lastTickAt, coins: coins, coinMin: coinMin, coinUnits: coinUnits, visits: visits });
  });
  return z;
}
function zooFindStudent(students, ownerId){
  return (Array.isArray(students) ? students : []).find(s => String(s.id) === String(ownerId)) || null;
}
function zooPetEntry(students, ownerId, petId, now){
  const owner = zooFindStudent(students, ownerId);
  if(!owner) return null;
  const t = now === undefined || now === null ? Date.now() : now;
  const pet = normalizePets(owner.pets).map(p => evolvePet(p, t)).find(p => String(p.id) === String(petId));
  if(!pet || pet.dead) return null;
  return { owner: owner, pet: pet };
}
function zooPrune(zoo, students, now){
  if(!zoo || typeof zoo !== 'object') return false;
  if(!Array.isArray(zoo.items)) zoo.items = [];
  const before = zoo.items.length;
  zoo.items = zoo.items.filter(it => {
    if(!it || !zooKeyOf(it.ownerId, it.petId)) return false;
    return !!zooPetEntry(students, it.ownerId, it.petId, now);
  });
  let changed = zoo.items.length !== before;
  zoo.items.forEach(it => {
    if(!(Number(it.lastTickAt) > 0)){
      it.lastTickAt = Math.max(0, petNum(it.since, 0)) || (now || Date.now());
      changed = true;
    }
  });
  return changed;
}
function zooTickOne(it, now, slow){
  if(!it || typeof it !== 'object') return false;
  if(!(Number(it.lastTickAt) > 0)) it.lastTickAt = Math.max(0, petNum(it.since, 0)) || now;
  const elapsed = now - Number(it.lastTickAt || 0);
  if(!(elapsed >= ZOO_MINUTE_MS)) return false;
  const n = Math.floor(elapsed / ZOO_MINUTE_MS);
  if(n <= 0) return false;
  const curCoins = Math.max(0, Math.floor(petNum(it.coins, 0)));
  const curUnits = zooUnitsOf(it);
  const rate = slow ? ZOO_SLOW_UNITS_PER_MINUTE : ZOO_UNITS_PER_MINUTE;
  const totalUnits = curUnits + n * rate;
  const add = Math.floor(totalUnits / ZOO_PROGRESS_UNITS);
  it.coins = Math.min(ZOO_COIN_MAX, curCoins + add);
  it.coinUnits = totalUnits % ZOO_PROGRESS_UNITS;
  it.coinMin = Math.floor(it.coinUnits / ZOO_UNITS_PER_MINUTE);
  it.visits = Math.min(999999999, Math.max(0, Math.floor(petNum(it.visits, 0))) + n * ZOO_VISITOR_PER_MINUTE);
  it.lastTickAt = Number(it.lastTickAt || 0) + n * ZOO_MINUTE_MS;
  return true;
}
function zooTickAll(zoo, students, now, rng, topLimit){
  if(!zoo || typeof zoo !== 'object') return false;
  const z = normalizeZoo(zoo);
  zoo.items = z.items;
  let changed = zooPrune(zoo, students, now);
  const topMap = zooTopRankMap(students, topLimit);
  zoo.items.forEach(it => {
    const slow = !!topMap[String(it.ownerId)];
    if(zooTickOne(it, now, slow)) changed = true;
  });
  return changed;
}
function zooRemainingMs(it, now, slow){
  const t = now || Date.now();
  const last = Number(it && it.lastTickAt) > 0 ? Number(it && it.lastTickAt) : (Number(it && it.since) || t);
  const units = zooUnitsOf(it);
  const need = Math.max(1, ZOO_PROGRESS_UNITS - units);
  const rate = slow ? ZOO_SLOW_UNITS_PER_MINUTE : ZOO_UNITS_PER_MINUTE;
  const mins = Math.ceil(need / rate);
  const elapsed = Math.max(0, t - last);
  const fracMs = elapsed % ZOO_MINUTE_MS;
  return Math.max(0, mins * ZOO_MINUTE_MS - fracMs);
}
function zooWholeCoins(it){ return Math.max(0, Math.floor(petNum(it && it.coins, 0))); }
function zooCoinTotal(it){
  const whole = zooWholeCoins(it);
  return whole + zooUnitsOf(it) / ZOO_PROGRESS_UNITS;
}
function zooCoinValueText(v){
  const n = Math.max(0, Number(v) || 0);
  if(Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}
function zooCoinText(it){ return zooCoinValueText(zooCoinTotal(it)); }
function zooVisibleItems(zoo, students, now, topLimit){
  const z = normalizeZoo(zoo);
  zooTickAll(z, students, now || Date.now(), null, topLimit);
  return z.items.filter(it => !!zooPetEntry(students, it.ownerId, it.petId, now));
}
function zooView(zoo, students, now, topLimit){
  return { items: zooVisibleItems(zoo, students, now || Date.now(), topLimit) };
}
function zooIsInZoo(zoo, ownerId, petId){
  const z = normalizeZoo(zoo);
  const key = zooKeyOf(ownerId, petId);
  return z.items.some(it => zooKeyOf(it.ownerId, it.petId) === key);
}
function zooPlacePet(zoo, students, ownerId, petId, now, topLimit){
  if(!zoo || typeof zoo !== 'object') return { ok:false, error:'动物园不存在' };
  const t = now || Date.now();
  zooTickAll(zoo, students, t, null, topLimit);
  const entry = zooPetEntry(students, ownerId, petId, t);
  if(!entry) return { ok:false, error:'没有找到这只存活的宠物' };
  const key = zooKeyOf(ownerId, petId);
  if(zoo.items.some(it => zooKeyOf(it.ownerId, it.petId) === key)) return { ok:true, already:true, msg:'这只宠物已经在动物园里了' };
  const info = zooRankInfo(students, ownerId, topLimit);
  zoo.items.push({ ownerId:String(ownerId), petId:String(petId), since:t, lastTickAt:t, coins:0, coinMin:0, coinUnits:0, visits:0 });
  return {
    ok:true,
    slow: !!info.slow,
    rank: info.rank || 0,
    limit: info.limit || 0,
    msg: info.slow ? '已把宠物送进动物园（前 ' + info.limit + ' 名收益较慢：每 7 小时 1 枚金币）' : '已把宠物送进动物园'
  };
}
function zooRemovePet(zoo, students, ownerId, petId){
  if(!zoo || typeof zoo !== 'object') return { ok:false, error:'动物园不存在' };
  const z = normalizeZoo(zoo);
  const key = zooKeyOf(ownerId, petId);
  const before = z.items.length;
  z.items = z.items.filter(it => zooKeyOf(it.ownerId, it.petId) !== key);
  zoo.items = z.items;
  if(before === z.items.length) return { ok:true, msg:'宠物不在动物园里' };
  return { ok:true, msg:'已把宠物接回' };
}
function zooExchangeable(it){
  return !!it && Number.isInteger(Number(it.coins)) && Number(it.coins) >= 1;
}
/* 兑换：清洗到当前时间，按整金币兑换（1 金币 = 1 积分），不足 1 金币的进度保留。 */
function zooExchangeForStudent(zoo, students, ownerId, petId, now, topLimit){
  if(!zoo || typeof zoo !== 'object') return { ok:false, error:'动物园不存在' };
  const t = now || Date.now();
  zooTickAll(zoo, students, t, null, topLimit);
  const key = zooKeyOf(ownerId, petId);
  const it = zoo.items.find(x => zooKeyOf(x.ownerId, x.petId) === key);
  if(!it) return { ok:false, error:'宠物不在动物园里' };
  const entry = zooPetEntry(students, ownerId, petId, t);
  if(!entry) return { ok:false, error:'这只宠物已经离开了' };
  const coins = Math.floor(petNum(it.coins, 0));
  if(!zooExchangeable(it) || coins < 1) return { ok:false, error:'金币还没攒满 1 枚，暂时不能兑换' };
  it.coins = 0;
  entry.owner.score = petRound1(petNum(entry.owner.score, 0) + coins);
  feedPets(entry.owner, coins, t);
  return { ok:true, coins:coins, owner:entry.owner, pet:entry.pet, msg:'已兑换 ' + coins + ' 积分到 ' + entry.owner.name + ' 的账上' };
}

/* 状态：dead / sick / hungry / sad / happy */
function petKindOfName(id){
  const names = {cat:'橘猫',dog:'小狗',rabbit:'兔子',hamster:'仓鼠',panda:'熊猫',fox:'狐狸',bear:'小熊',pig:'小猪',koala:'考拉',tiger:'老虎',lion:'狮子',monkey:'猴子',frog:'青蛙',penguin:'企鹅',chick:'小鸡',owl:'猫头鹰',cow:'奶牛',sheep:'绵羊',mouse:'老鼠',whale:'鲸鱼',octopus:'章鱼',turtle:'乌龟',bee:'蜜蜂',butterfly:'蝴蝶',fish:'小鱼',snail:'蜗牛',crab:'螃蟹',unicorn:'独角兽',dragon:'小龙',dino:'小恐龙'};
  return names[String(id || '')] || '宠物';
}
function petStatusOf(p){
  if(p.dead) return 'dead';
  if(p.sick) return 'sick';
  if(p.hunger <= 0) return 'hungry';
  if(p.mood === 'sad') return 'sad';
  return 'happy';
}
function petBubbleText(p, scene, rand){
  const r = rand || Math.random;
  const list = PET_PHRASES[scene] || PET_PHRASES.pet;
  return list[Math.floor(r() * list.length) % list.length];
}

async function readJSON(env, key, fallback) {
  try {
    const v = await env.KV.get(key, 'json');
    return v == null ? fallback : v;
  } catch (e) { return fallback; }
}
async function writeJSON(env, key, value, opts) {
  await env.KV.put(key, JSON.stringify(value), opts || {});
}

const DEFAULT_SHOP = { avatar: 25, name: 20, pet: 15 };
function normalizeShop(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const pick = (v, d) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 0 && n <= 999 ? n : d;
  };
  return { avatar: pick(src.avatar, DEFAULT_SHOP.avatar), name: pick(src.name, DEFAULT_SHOP.name), pet: pick(src.pet, DEFAULT_SHOP.pet) };
}
function emptyState() {
  return { students: [], records: [], history: [], addItems: null, subItems: null, version: 0, updatedAt: 0, className: '默认班级', shop: { ...DEFAULT_SHOP }, zoo: emptyZoo(), zooTopLimit: 6, pureMode: false, holidays: [] };
}
/* ===== 多班级：每个班级使用独立 KV 状态键；默认班级沿用 state 键兼容旧数据 ===== */
const CLASSES_KEY = 'classes';
function normClassId(id){
  const s = String(id == null ? '' : id).trim();
  return /^[A-Za-z0-9_-]{1,40}$/.test(s) ? s : 'default';
}
function classStateKey(id){
  const cid = normClassId(id);
  return cid === 'default' ? STATE_KEY : 'state:' + cid;
}
function sanitizeClassName(name){
  return String(name == null ? '' : name).trim().slice(0, 20);
}
function newClassId(){
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return 'c' + Array.from(bytes, b => b.toString(36).padStart(2, '0')).join('').slice(0, 10);
}
async function getClassMeta(env){
  let meta = await readJSON(env, CLASSES_KEY, null);
  if(!meta || !Array.isArray(meta.list) || !meta.list.length){
    const legacy = await readJSON(env, STATE_KEY, null);
    const legacyName = sanitizeClassName(legacy && legacy.className) || '默认班级';
    meta = { list: [{ id: 'default', name: legacyName, createdAt: (legacy && Number(legacy.updatedAt)) || now() }], activeClassId: 'default' };
    await writeJSON(env, CLASSES_KEY, meta);
  }
  const seen = new Set();
  meta.list = meta.list.filter(c => c && c.id).map(c => ({
    id: normClassId(c.id),
    name: sanitizeClassName(c.name) || '默认班级',
    createdAt: Math.max(0, Number(c.createdAt) || 0) || now()
  })).filter(c => { if(seen.has(c.id)) return false; seen.add(c.id); return true; });
  if(!meta.list.length) meta.list = [{ id:'default', name:'默认班级', createdAt:now() }];
  if(!meta.activeClassId || !meta.list.some(c => c.id === meta.activeClassId)) meta.activeClassId = meta.list[0].id;
  return meta;
}
async function ensureClass(env, rawId, rawName){
  const meta = await getClassMeta(env);
  const cid = rawId ? normClassId(rawId) : meta.activeClassId || 'default';
  const name = sanitizeClassName(rawName);
  let entry = meta.list.find(c => c.id === cid);
  if(!entry){
    entry = { id:cid, name:name || (cid === 'default' ? '默认班级' : '新班级'), createdAt:now() };
    meta.list.push(entry);
    await writeJSON(env, CLASSES_KEY, meta);
  } else if(name && name !== entry.name){
    entry.name = name;
    await writeJSON(env, CLASSES_KEY, meta);
  }
  return cid;
}
async function listClasses(env){
  const meta = await getClassMeta(env);
  const out = [];
  for(const c of meta.list){
    const st = await readJSON(env, classStateKey(c.id), null);
    const students = st && Array.isArray(st.students) ? st.students.length : 0;
    out.push({
      id: c.id,
      name: sanitizeClassName(st && st.className) || c.name || '默认班级',
      createdAt: c.createdAt || 0,
      updatedAt: (st && Number(st.updatedAt)) || 0,
      studentCount: students
    });
  }
  return { list: out, activeClassId: meta.activeClassId || (out[0] && out[0].id) || 'default' };
}
async function resolveClassId(env, classId){
  const raw = String(classId == null ? '' : classId).trim();
  if(raw) return normClassId(raw);
  const meta = await getClassMeta(env);
  return normClassId(meta.activeClassId);
}
async function getState(env, classId) {
  const cid = await resolveClassId(env, classId);
  const st = await readJSON(env, classStateKey(cid), null);
  if (!st || typeof st !== 'object'){ const empty = emptyState(); empty.classId = cid; return empty; }
  if (!Array.isArray(st.students)) st.students = [];
  if (!Array.isArray(st.records)) st.records = [];
  if (!Array.isArray(st.history)) st.history = [];
  if (typeof st.version !== 'number') st.version = 0;
  st.shop = normalizeShop(st.shop);
  st.zooTopLimit = normalizeZooTopLimit(st.zooTopLimit);
  st.pureMode = !!st.pureMode;
  st.holidays = normalizeHolidays(st.holidays);
  PET_HOLIDAYS = st.holidays;
  st.students.forEach(s => {
    s.pets = normalizePets(s.pets);
    s.petAdoptCount = Math.max(Math.floor(petNum(s.petAdoptCount, 0)), s.pets.length > 0 ? 1 : 0);
    s.petBuyBlockUntil = petNum(s.petBuyBlockUntil, 0);
  });
  st.zoo = normalizeZoo(st.zoo);
  zooTickAll(st.zoo, st.students, now(), Math.random, st.zooTopLimit);
  st.classId = cid;
  return st;
}
async function saveState(env, st, classId) {
  const cid = normClassId(classId || st.classId || 'default');
  st.classId = cid;
  st.version = (Number(st.version) || 0) + 1;
  st.updatedAt = now();
  if (st.records.length > 300) st.records = st.records.slice(-300);
  if (st.history.length > 1500) st.history = st.history.slice(-1500);
  st.holidays = normalizeHolidays(st.holidays);
  PET_HOLIDAYS = st.holidays;
  st.zoo = normalizeZoo(st.zoo);
  await writeJSON(env, classStateKey(cid), st);
  return st;
}

function newToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
function newSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(String(password)), { name: 'PBKDF2' }, false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 60000, hash: 'SHA-256' }, key, 256);
  return Array.from(new Uint8Array(bits), b => b.toString(16).padStart(2, '0')).join('');
}
async function createSession(env, user) {
  const token = newToken();
  await writeJSON(env, 'sess:' + token, { name: user.name, role: user.role }, { expirationTtl: SESSION_TTL });
  return token;
}
async function authUser(request, env) {
  const header = request.headers.get('Authorization') || '';
  const m = header.match(/^Bearer\s+([a-f0-9]{32,})$/i);
  if (!m) return null;
  const sess = await readJSON(env, 'sess:' + m[1], null);
  if (!sess) return null;
  return { ...sess, token: m[1] };
}
async function requireAuth(request, env) {
  const user = await authUser(request, env);
  if (!user) return null;
  return user;
}
async function getUsers(env) {
  const users = await readJSON(env, USERS_KEY, []);
  return Array.isArray(users) ? users : [];
}

function petViewOfStudent(s, t) {
  const pets = normalizePets(s.pets).map(p => evolvePet(p, t));
  return { ...s, pets, petAdoptCount:Math.max(Math.floor(petNum(s.petAdoptCount, 0)), pets.length > 0 ? 1 : 0), petBuyBlockUntil:petNum(s.petBuyBlockUntil, 0) };
}
function publicState(st, extra) {
  const t = now();
  st.holidays = normalizeHolidays(st.holidays);
  PET_HOLIDAYS = st.holidays;
  const students = st.students.map(s => petViewOfStudent(s, t));
  return {
    ok: true,
    classId: st.classId || 'default',
    version: st.version,
    updatedAt: st.updatedAt,
    className: st.className || '默认班级',
    serverTime: t,
    students: students,
    records: st.records,
    history: st.history,
    addItems: st.addItems,
    subItems: st.subItems,
    shop: normalizeShop(st.shop),
    zooTopLimit: normalizeZooTopLimit(st.zooTopLimit),
    pureMode: !!st.pureMode,
    zoo: zooView(st.zoo, st.students, t, normalizeZooTopLimit(st.zooTopLimit)),
    holidays: st.holidays,
    ...extra
  };
}
function sanitizeInitial(v) {
  const s = String(v || '').toUpperCase();
  return /^[A-Z]$/.test(s) ? s : '#';
}
const SURNAME_GROUPS = {
  A:'安艾敖阿奥',
  B:'白包鲍毕卞邴薄卜步别暴贝贲边柏班巴',
  C:'曹岑柴常车陈成程池充储楚褚淳从崔蔡苍巢晁昌',
  D:'戴邓狄刁丁董窦都杜段堵端东党但',
  E:'鄂',
  F:'范方房费冯凤伏扶符傅富封丰樊法奉',
  G:'甘高郜戈葛耿弓公龚巩勾古谷顾关管桂郭国盖干',
  H:'韩郝何贺洪侯后胡花华桓黄惠霍红弘宦衡呼海哈和',
  J:'姬吉纪季蓟冀贾简江姜蒋焦金靳荆井景居鞠巨晋郏汲嵇计家',
  K:'康柯孔寇匡夔阚亢况空',
  L:'赖蓝郎劳雷冷黎李利厉连廉梁廖林蔺凌刘柳龙娄卢鲁陆路逯吕栾罗骆隆闾郦',
  M:'马毛茅梅蒙孟糜米宓苗闵明莫牟牧慕满麻',
  N:'那倪聂宁牛农钮南年能',
  O:'欧区',
  P:'潘庞裴彭皮平蒲濮浦逄朴',
  Q:'戚齐祁钱强乔秦邱裘曲屈瞿全权却钦漆亓阙覃仇',
  R:'冉任荣茹阮芮汝',
  S:'沙单商赏邵佘申沈盛施石时史舒帅双水司松宋苏宿隋孙索韶山',
  T:'谈汤唐陶滕田通童涂屠拓台太',
  W:'万汪王危韦卫魏温文闻翁巫邬吴伍武乌沃蔚微',
  X:'小奚郗习席夏鲜咸相向项萧谢辛邢幸熊徐许胥薛荀轩西',
  Y:'严言阎颜晏燕羊阳杨姚叶伊易殷尹应雍尤于余俞虞禹郁喻元袁岳云越阴印养游有乐',
  Z:'臧曾翟詹张章赵甄郑支钟周朱诸祝庄卓訾宗邹祖左宰湛仲战查'
};
const COMPOUND_INITIALS = {
  '欧阳':'O','司马':'S','上官':'S','夏侯':'X','诸葛':'Z','闻人':'W','东方':'D','赫连':'H',
  '皇甫':'H','尉迟':'Y','公羊':'G','澹台':'T','公冶':'G','宗政':'Z','濮阳':'P','淳于':'C',
  '单于':'C','太叔':'T','申屠':'S','公孙':'G','仲孙':'Z','轩辕':'X','令狐':'L','钟离':'Z',
  '宇文':'Y','长孙':'Z','慕容':'M','鲜于':'X','闾丘':'L','司徒':'S','司空':'S','亓官':'Q',
  '司寇':'S','子车':'Z','颛孙':'Z','端木':'D','巫马':'W','公西':'G','漆雕':'Q','乐正':'Y',
  '壤驷':'R','公良':'G','拓跋':'T','夹谷':'J','宰父':'Z','谷梁':'G','段干':'D','百里':'B',
  '东郭':'D','南门':'N','呼延':'H','羊舌':'Y','微生':'W','梁丘':'L','左丘':'Z','东门':'D',
  '西门':'X','南宫':'N','第五':'D'
};
const SURNAME_PY = {"谭": "t", "檀": "t", "邰": "t", "曾": "z", "单": "s", "解": "x", "仇": "q", "区": "o", "查": "z", "朴": "p", "乐": "y", "盖": "g", "缪": "m", "覃": "q", "召": "s", "繁": "p", "员": "y", "尉": "y", "秘": "b", "冼": "x", "折": "s", "都": "d", "隗": "w", "郇": "x", "郗": "x", "逄": "p", "仉": "z", "佴": "n", "幺": "y", "长": "z", "重": "c", "种": "c", "祭": "z", "藏": "z", "相": "x", "能": "n", "阚": "k", "訾": "z", "过": "g", "华": "h", "任": "r", "燕": "y", "纪": "j", "舍": "s", "万": "w", "句": "g", "勾": "g", "费": "f", "宓": "m", "那": "n", "蕃": "p", "缴": "j"};
const SURNAME_MAP = {};
Object.keys(SURNAME_GROUPS).forEach(k => { for (const ch of SURNAME_GROUPS[k]) SURNAME_MAP[ch] = k; });
function initialForName(name) {
  const n = String(name || '').trim();
  if (!n) return '#';
  if (/^[A-Za-z]/.test(n)) return n[0].toUpperCase();
  const two = n.slice(0, 2);
  if (COMPOUND_INITIALS[two]) return COMPOUND_INITIALS[two];
  const py = SURNAME_PY[n[0]];
  if (py) return py[0].toUpperCase();
  return SURNAME_MAP[n[0]] || '#';
}

function initialFor(student) {
  return sanitizeInitial(student.initial);
}

async function handleRegister(request, env) {
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  const password = String(body.password || '');
  if (!name || name.length > 20) return json({ ok: false, error: '请输入老师姓名（20 字以内）' }, 400);
  if (password.length < 6) return json({ ok: false, error: '密码至少 6 位' }, 400);
  const users = await getUsers(env);
  if (users.some(u => u.name === name)) return json({ ok: false, error: '这个名字已经注册，请直接登录' }, 400);
  const salt = newSalt();
  const hash = await hashPassword(password, salt);
  const isFirst = users.length === 0;
  const user = { name, salt, hash, role: isFirst ? 'admin' : 'teacher', createdAt: now() };
  users.push(user);
  await writeJSON(env, USERS_KEY, users);
  const token = await createSession(env, user);
  return json({ ok: true, token, name, role: user.role, isAdmin: isFirst, first: isFirst });
}

async function handleLogin(request, env) {
  const body = await request.json().catch(() => ({}));
  const name = String(body.name || '').trim();
  const password = String(body.password || '');
  const users = await getUsers(env);
  const user = users.find(u => u.name === name);
  if (!user) return json({ ok: false, error: '没有找到这位老师，请先注册' }, 401);
  const hash = await hashPassword(password, user.salt);
  if (hash !== user.hash) return json({ ok: false, error: '密码不正确' }, 401);
  const token = await createSession(env, user);
  return json({ ok: true, token, name, role: user.role, isAdmin: user.role === 'admin' });
}

async function verifyPasswordOf(env, name, password) {
  const users = await getUsers(env);
  const u = users.find(x => x.name === name);
  if (!u) return false;
  const hash = await hashPassword(String(password || ''), u.salt);
  return hash === u.hash;
}

async function handleOp(request, env, user) {
  const body = await request.json().catch(() => ({}));
  await ensureClass(env, body.classId, '');
  const st = await getState(env, body.classId);
  const type = String(body.type || '');
  zooTickAll(st.zoo, st.students, now(), Math.random, st.zooTopLimit);

  if (st.pureMode && (type === 'petShop' || type === 'zooPlace' || type === 'zooRemove' || type === 'zooExchange')) {
    return json({ ok: false, error: '纯净模式下已关闭该功能' }, 403);
  }

  if (type === 'pureMode') {
    if (typeof body.pureMode !== 'boolean') return json({ ok: false, error: '纯净模式参数无效' }, 400);
    st.pureMode = body.pureMode;
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'score') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const delta = round1(body.delta);
    if (!delta) return json({ ok: false, error: '分数不能为 0' }, 400);
    s.score = round1((Number(s.score) || 0) + delta);
    const petAt = now();
    if (delta > 0) feedPets(s, delta, petAt);
    else saddenPets(s, delta, petAt);
    if (body.initial && !s.initial) s.initial = initialFor(body);
    const rec = {
      rid, time: Number(body.time) || now(), name: s.name, studentId: s.id,
      item: String(body.item || '自定义').slice(0, 30), delta: delta,
      initial: s.initial || initialFor(body)
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'pick') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const rec = {
      rid, time: Number(body.time) || now(), kind: 'pick',
      name: String(body.name || '').slice(0, 120), studentId: null,
      item: String(body.item || '随机点名').slice(0, 40), delta: 0,
      initial: '#', undeletable: true
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'shop') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const kind = String(body.shopKind || '');
    const price = normalizeShop(st.shop);
    if (!['avatar', 'name', 'combo'].includes(kind)) return json({ ok: false, error: '兑换类型不正确' }, 400);
    const cost = kind === 'avatar' ? price.avatar : kind === 'name' ? price.name : (price.avatar + price.name);
    if ((Number(s.score) || 0) < cost) return json({ ok: false, error: '积分不足：需要 ' + cost + ' 分' }, 409);
    let newName = s.name;
    let newNick = s.nickname || '';
    let newAvatar = s.avatar;
    if (kind === 'name' || kind === 'combo') {
      const hasNickField = Object.prototype.hasOwnProperty.call(body, 'nickname');
      newNick = String((hasNickField ? body.nickname : body.name) || '').trim().slice(0, 20);
      if (hasNickField && typeof body.name === 'string') {
        const realName = body.name.trim().slice(0, 20);
        if (!realName) return json({ ok: false, error: '姓名不能为空' }, 400);
        newName = realName;
      }
      if (!newNick) return json({ ok: false, error: '昵称不能为空' }, 400);
      if (newNick === newName) return json({ ok: false, error: '昵称不能和姓名相同' }, 400);
      if (st.students.some(x => String(x.id) !== String(s.id) && x.name === newName)) {
        return json({ ok: false, error: '已存在同名学生，请换一个姓名' }, 409);
      }
      if (st.students.some(x => String(x.id) !== String(s.id) && (x.name === newNick || String(x.nickname || '') === newNick))) {
        return json({ ok: false, error: '该昵称已被其他同学使用，请换一个昵称' }, 409);
      }
    }
    if (kind === 'avatar' || kind === 'combo') {
      const av = body.avatar;
      if (av === null) {
        newAvatar = null;
      } else if (av && typeof av === 'object') {
        if (av.type === 'image' && typeof av.src === 'string' && /^data:image\/(png|jpe?g|webp);base64,/i.test(av.src) && av.src.length <= 400000) {
          newAvatar = { type: 'image', src: av.src };
        } else if (av.type === 'color' && /^#[0-9a-fA-F]{6}$/.test(String(av.color || ''))) {
          newAvatar = { type: 'color', color: String(av.color) };
        } else {
          return json({ ok: false, error: '头像格式不正确' }, 400);
        }
      } else if (av !== undefined) {
        return json({ ok: false, error: '头像格式不正确' }, 400);
      }
    }
    s.score = round1((Number(s.score) || 0) - cost);
    s.name = newName;
    s.nickname = newNick;
    s.avatar = newAvatar;
    s.initial = initialForName(s.name);
    const item = kind === 'avatar' ? '积分商店 · 换头像' : kind === 'name' ? '积分商店 · 换昵称' : '积分商店 · 换头像+换昵称';
    st.records.forEach(r => {
      if (String(r.studentId) === String(s.id)) { r.name = s.name; r.initial = s.initial; }
    });
    st.history.forEach(r => {
      if (String(r.studentId) === String(s.id)) { r.name = s.name; r.initial = s.initial; }
    });
    const rec = {
      rid, time: Number(body.time) || now(), kind: 'shop', locked: true,
      name: s.name, studentId: s.id, item, delta: -cost,
      initial: s.initial, shopKind: kind, cost
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'shopPrice') {
    const cur = normalizeShop(st.shop);
    const price = normalizeShop({
      avatar: body.avatar !== undefined && body.avatar !== null ? body.avatar : cur.avatar,
      name: body.name !== undefined && body.name !== null ? body.name : cur.name,
      pet: body.pet !== undefined && body.pet !== null ? body.pet : cur.pet
    });
    st.shop = price;
    const curZL = normalizeZooTopLimit(st.zooTopLimit);
    if (body.zooTopLimit !== undefined && body.zooTopLimit !== null) {
      const zlText = String(body.zooTopLimit).trim();
      const zl = Number(zlText);
      if (zlText === '' || !Number.isInteger(zl) || zl < 0 || zl > 999) {
        return json({ ok: false, error: st.pureMode ? '纯净模式下已关闭动物园收益较慢前 N 名设置' : '动物园收益较慢前 N 名需为 0–999 的整数（0 表示不限制）' }, st.pureMode ? 403 : 400);
      }
      if (st.pureMode && zl !== curZL) {
        return json({ ok: false, error: '纯净模式下已隐藏动物园收益较慢前 N 名设置' }, 403);
      }
      st.zooTopLimit = zl;
    }
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'holidays') {
    st.holidays = normalizeHolidays(Array.isArray(body.holidays) ? body.holidays : []);
    PET_HOLIDAYS = st.holidays;
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'verifyPwd') {
    const ok = await verifyPasswordOf(env, user.name, body.password);
    if (!ok) return json({ ok: false, error: '登录密码不正确' }, 403);
    return json({ ok: true, name: user.name });
  }

  if (type === 'undo' || type === 'redo') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const refRid = String(body.refRid || '');
    const rec = st.records.find(r => r.rid === refRid) || st.history.slice().reverse().find(r => r.rid === refRid);
    if (!rec) return json({ ok: false, error: '要操作的记录已不存在' }, 404);
    if (['pick', 'shop', 'pet', 'undo', 'redo'].includes(rec.kind) || rec.locked || rec.undeletable) {
      return json({ ok: false, error: '这条记录不能撤销或恢复' }, 400);
    }
    if (type === 'undo' && rec.undone) return json({ ok: false, error: '该操作已经撤销过了' }, 409);
    if (type === 'redo' && !rec.undone) return json({ ok: false, error: '该操作不需要恢复' }, 409);
    const s = st.students.find(x => String(x.id) === String(rec.studentId));
    if (s) s.score = round1((Number(s.score) || 0) + (type === 'undo' ? -(Number(rec.delta) || 0) : (Number(rec.delta) || 0)));
    const stamp = Number(body.time) || now();
    rec.undone = (type === 'undo');
    if (type === 'undo') rec.undoneAt = stamp; else delete rec.undoneAt;
    const hrec = st.history.find(h => h.rid === refRid);
    if (hrec) { hrec.undone = rec.undone; if (type === 'undo') hrec.undoneAt = stamp; else delete hrec.undoneAt; }
    const audit = {
      rid, time: stamp, kind: type, locked: true, undeletable: true, refRid,
      name: rec.name, studentId: rec.studentId,
      item: (type === 'undo' ? '撤销：' : '恢复：') + String(rec.item || ''), delta: 0,
      initial: rec.initial || (rec.name ? initialForName(rec.name) : '#')
    };
    st.records.push(audit);
    st.history.push({ ...audit });
    if (st.records.length > 300) st.records = st.records.slice(-300);
    if (st.history.length > 1500) st.history = st.history.slice(-1500);
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'batchScore') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid || r.rid.startsWith(rid + '-'))) return json(publicState(st));
    const ids = Array.isArray(body.ids) ? body.ids.map(x => String(x)) : [];
    if (!ids.length) return json({ ok: false, error: '请先选择学生' }, 400);
    const delta = round1(body.delta);
    if (!delta) return json({ ok: false, error: '分数不能为 0' }, 400);
    const item = String(body.item || (delta > 0 ? '批量加分' : '批量扣分')).slice(0, 30);
    const stamp = Number(body.time) || now();
    let n = 0;
    ids.forEach((sid, i) => {
      const s = st.students.find(x => String(x.id) === sid);
      if (!s) return;
      const rrid = (rid + '-' + i).slice(0, 64);
      if (st.records.some(r => r.rid === rrid)) return;
      s.score = round1((Number(s.score) || 0) + delta);
      const petAt = now();
      if (delta > 0) feedPets(s, delta, petAt); else saddenPets(s, delta, petAt);
      const rec = {
        rid: rrid, time: stamp + i, name: s.name, studentId: s.id,
        item, delta, initial: s.initial || initialForName(s.name)
      };
      st.records.push(rec);
      st.history.push({ ...rec });
      n++;
    });
    if (!n) return json({ ok: false, error: '没有可操作的学生' }, 404);
    if (st.records.length > 300) st.records = st.records.slice(-300);
    if (st.history.length > 1500) st.history = st.history.slice(-1500);
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'petAdopt') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const kind = String(body.kind || 'cat');
    const t0 = now();
    s.pets = normalizePets(s.pets).map(p => evolvePet(p, t0));
    const petPrice = normalizeShop(st.shop).pet;
    const res = adoptPetForStudent(s, kind, t0, () => Math.random().toString(36).slice(2, 7), petPrice);
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    const rec = {
      rid, time: Number(body.time) || t0, kind: 'pet', locked: true,
      name: s.name, studentId: s.id, item: '领养宠物 · ' + (body.label || res.pet.kind) + (res.free ? '（首次免费）' : ''),
      delta: res.free ? 0 : -res.cost, initial: s.initial || initialForName(s.name), petKind: res.pet.kind
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'petPet') {
    return json({ ok: false, error: '摸头功能已移除' }, 400);
  }

  if (type === 'petShop') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const t0 = now();
    s.pets = normalizePets(s.pets).map(p => evolvePet(p, t0));
    const res = petShopBuy(s, body.petId, String(body.itemId || ''), t0);
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    const rec = {
      rid, time: Number(body.time) || t0, kind: 'pet', locked: true,
      name: s.name, studentId: s.id, item: '宠物商店 · ' + res.item.name,
      delta: -res.cost, initial: s.initial || initialForName(s.name), petKind: res.pet.kind
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'petReplace') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const t0 = now();
    s.pets = normalizePets(s.pets).map(p => evolvePet(p, t0));
    const res = petReplaceForStudent(s, body.petId, body.kind, t0);
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    const oldK = petKindOfName(res.oldKind), newK = petKindOfName(res.pet.kind);
    const rec = {
      rid, time: Number(body.time) || t0, kind: 'pet', locked: true,
      name: s.name, studentId: s.id, item: '更换宠物 · ' + oldK + ' → ' + newK,
      delta: -res.cost, initial: s.initial || initialForName(s.name), petKind: res.pet.kind
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'petAbandon') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const s = st.students.find(x => String(x.id) === String(body.studentId));
    if (!s) return json({ ok: false, error: '学生不存在，请先在电脑端同步名单' }, 404);
    const t0 = now();
    s.pets = normalizePets(s.pets).map(p => evolvePet(p, t0));
    const res = petAbandonForStudent(s, body.petId, t0, st.zoo);
    if (!res.ok) return json({ ok: false, error: res.error }, 409);
    const oldK = petKindOfName(res.oldKind);
    const rec = {
      rid, time: Number(body.time) || t0, kind: 'pet', locked: true,
      name: s.name, studentId: s.id, item: '舍弃宠物 · ' + oldK,
      delta: -res.cost, initial: s.initial || initialForName(s.name), petKind: res.oldKind
    };
    st.records.push(rec);
    st.history.push({ ...rec });
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'zooPlace' || type === 'zooRemove' || type === 'zooExchange') {
    const rid = String(body.rid || '').slice(0, 64);
    if (!rid) return json({ ok: false, error: '记录编号缺失' }, 400);
    if (st.records.some(r => r.rid === rid)) return json(publicState(st));
    const sid = String(body.studentId || '');
    const pid = String(body.petId || '');
    const t0 = now();
    if (type === 'zooPlace') {
      const res = zooPlacePet(st.zoo, st.students, sid, pid, t0, st.zooTopLimit);
      if (!res.ok) return json({ ok: false, error: res.error }, 409);
    } else if (type === 'zooRemove') {
      const res = zooRemovePet(st.zoo, st.students, sid, pid);
      if (!res.ok) return json({ ok: false, error: res.error }, 409);
    } else {
      const res = zooExchangeForStudent(st.zoo, st.students, sid, pid, t0, st.zooTopLimit);
      if (!res.ok) return json({ ok: false, error: res.error }, 409);
      const rec = {
        rid, time: Number(body.time) || t0, kind: 'zoo', locked: true,
        name: res.owner.name, studentId: res.owner.id,
        item: '动物园金币兑换 · ' + petKindOfName(res.pet.kind) + '（' + res.coins + ' 金币）',
        delta: res.coins, initial: res.owner.initial || initialForName(res.owner.name), petKind: res.pet.kind
      };
      st.records.push(rec);
      st.history.push({ ...rec });
      if (st.records.length > 300) st.records = st.records.slice(-300);
      if (st.history.length > 1500) st.history = st.history.slice(-1500);
    }
    await saveState(env, st);
    return json(publicState(st));
  }

  if (type === 'delete') {
    const rid = String(body.rid || '').slice(0, 64);
    const idx = st.records.findIndex(r => r.rid === rid);
    if (idx < 0) return json({ ok: false, error: '该记录已不存在' }, 404);
    const rec = st.records[idx];
    if (rec.kind === 'undo' || rec.kind === 'redo' || rec.undeletable && rec.locked) {
      return json({ ok: false, error: '撤销/恢复记录不能删除' }, 403);
    }
    if (rec.undone) {
      return json({ ok: false, error: '已撤销的记录不能删除' }, 409);
    }
    if (rec.kind === 'shop' || rec.locked) {
      return json({ ok: false, error: rec.kind === 'pet' ? '领养宠物的记录不能删除' : rec.kind === 'zoo' ? '动物园兑换记录不能删除' : '积分商店消费记录不能删除' }, 403);
    }
    const isPick = rec.kind === 'pick' || rec.undeletable;
    const isNeg = !isPick && Number(rec.delta) < 0;
    if (isPick || isNeg) {
      const ok = await verifyPasswordOf(env, user.name, body.adminPassword);
      if (!ok) return json({ ok: false, error: '登录密码不正确' }, 403);
    }
    if (!isPick && rec.studentId) {
      const s = st.students.find(x => String(x.id) === String(rec.studentId));
      if (s) s.score = round1((Number(s.score) || 0) - (Number(rec.delta) || 0));
    }
    st.records.splice(idx, 1);
    const hi = st.history.findIndex(h => h.rid === rid);
    if (hi >= 0) st.history.splice(hi, 1);
    await saveState(env, st);
    return json(publicState(st));
  }

  return json({ ok: false, error: '未知操作' }, 400);
}

async function handleRoster(request, env, user) {
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.students)) return json({ ok: false, error: '名单格式不正确' }, 400);
  await ensureClass(env, body.classId, body.className || '');
  const st = await getState(env, body.classId);
  const byId = new Map(st.students.map(s => [s.id, s]));
  const next = [];
  for (const raw of body.students.slice(0, 200)) {
    const id = String(raw.id || '').slice(0, 64);
    if (!id) continue;
    const old = byId.get(id);
    const rawPets = Array.isArray(raw.pets) ? normalizePets(raw.pets) : (old ? normalizePets(old.pets) : []);
    const student = {
      id,
      name: String(raw.name || '').slice(0, 20) || (old ? old.name : '未命名'),
      nickname: typeof raw.nickname === 'string' ? raw.nickname.trim().slice(0, 20) : (old ? (old.nickname || '') : ''),
      score: old ? round1(old.score) : round1(raw.score),
      initial: sanitizeInitial(raw.initial || (old ? old.initial : '#')),
      avatar: raw.avatar || (old ? old.avatar : undefined),
      pets: rawPets,
      petAdoptCount: Math.max(Math.floor(petNum(raw.petAdoptCount, old ? petNum(old.petAdoptCount, 0) : 0)), rawPets.length > 0 ? 1 : 0),
      petBuyBlockUntil: petNum(raw.petBuyBlockUntil, old ? petNum(old.petBuyBlockUntil, 0) : 0)
    };
    if (old && old.name !== student.name) {
      const initial = initialForName(student.name);
      student.initial = initial;
      for (const r of st.records) {
        if (String(r.studentId) === String(id)) { r.name = student.name; r.initial = initial; }
      }
      for (const r of st.history) {
        if (String(r.studentId) === String(id)) { r.name = student.name; r.initial = initial; }
      }
    }
    next.push(student);
    byId.delete(id);
  }
  st.students = next;
  if (Array.isArray(body.addItems)) st.addItems = body.addItems.slice(0, 40);
  if (Array.isArray(body.subItems)) st.subItems = body.subItems.slice(0, 40);
  if (body.className) st.className = String(body.className).slice(0, 30);
  await saveState(env, st);
  return json(publicState(st));
}

async function handleSyncUpload(request, env, user) {
  const body = await request.json().catch(() => ({}));
  if (!Array.isArray(body.students)) return json({ ok: false, error: '名单格式不正确' }, 400);
  await ensureClass(env, body.classId, body.className || '');
  const st = await getState(env, body.classId);
  st.students = body.students.slice(0, 200).map((raw, i) => {
    const id = String(raw && raw.id != null ? raw.id : (i + 1)).slice(0, 64) || String(i + 1);
    return {
      id,
      name: String(raw.name || '未命名').slice(0, 20),
      nickname: typeof raw.nickname === 'string' ? raw.nickname.trim().slice(0, 20) : '',
      score: round1(raw.score),
      initial: sanitizeInitial(raw.initial || initialForName(String(raw.name || ''))),
      avatar: raw.avatar || undefined,
      pets: normalizePets(raw.pets),
      petAdoptCount: Math.max(Math.floor(petNum(raw.petAdoptCount, 0)), normalizePets(raw.pets).length > 0 ? 1 : 0),
      petBuyBlockUntil: petNum(raw.petBuyBlockUntil, 0)
    };
  });
  st.records = Array.isArray(body.records) ? body.records.slice(-300).map(r => ({ ...r })) : [];
  st.history = Array.isArray(body.history) ? body.history.slice(-1500).map(r => ({ ...r })) : [];
  if (Array.isArray(body.addItems)) st.addItems = body.addItems.slice(0, 40);
  if (Array.isArray(body.subItems)) st.subItems = body.subItems.slice(0, 40);
  if (body.shop) st.shop = normalizeShop(body.shop);
  if (body.zooTopLimit !== undefined && body.zooTopLimit !== null) st.zooTopLimit = normalizeZooTopLimit(body.zooTopLimit);
  else st.zooTopLimit = normalizeZooTopLimit(st.zooTopLimit);
  if (typeof body.pureMode === 'boolean') st.pureMode = body.pureMode;
  else st.pureMode = !!st.pureMode;
  if (body.className) st.className = String(body.className).slice(0, 30);
  if (body.zoo && typeof body.zoo === 'object') st.zoo = normalizeZoo(body.zoo);
  else st.zoo = emptyZoo();
  if (Array.isArray(body.holidays)) st.holidays = normalizeHolidays(body.holidays);
  PET_HOLIDAYS = st.holidays;
  await saveState(env, st);
  const users = await getUsers(env);
  return json(publicState(st, { me: { name: user.name, role: user.role, isAdmin: user.role === 'admin' }, hasAdmin: users.some(u => u.role === 'admin') }));
}

async function handleClasses(request, env, user){
  const meta = await getClassMeta(env);
  if (request.method === 'GET') {
    const lc = await listClasses(env);
    return json({ ok: true, classes: lc.list, activeClassId: lc.activeClassId, me: { name: user.name, role: user.role, isAdmin: user.role === 'admin' } });
  }
  if (request.method !== 'POST') return json({ ok: false, error: '不支持的请求方式' }, 405);
  const body = await request.json().catch(() => ({}));
  const action = String(body.action || '');
  if (action === 'create') {
    const name = sanitizeClassName(body.name);
    if (!name) return json({ ok: false, error: '班级名称不能为空' }, 400);
    let id = body.id ? normClassId(body.id) : newClassId();
    if (meta.list.some(c => c.id === id)) return json({ ok: false, error: '班级已存在' }, 409);
    const entry = { id, name, createdAt: now() };
    meta.list.push(entry);
    await writeJSON(env, CLASSES_KEY, meta);
    const st = emptyState();
    st.classId = id;
    st.className = name;
    await saveState(env, st, id);
    const lc = await listClasses(env);
    return json({ ok: true, class: lc.list.find(c => c.id === id) || null, classes: lc.list, activeClassId: lc.activeClassId });
  }
  if (action === 'rename') {
    const id = normClassId(body.id);
    const name = sanitizeClassName(body.name);
    if (!name) return json({ ok: false, error: '班级名称不能为空' }, 400);
    const entry = meta.list.find(c => c.id === id);
    if (!entry) return json({ ok: false, error: '班级不存在' }, 404);
    entry.name = name;
    await writeJSON(env, CLASSES_KEY, meta);
    const st = await getState(env, id);
    st.className = name;
    await saveState(env, st, id);
    const lc = await listClasses(env);
    return json({ ok: true, classes: lc.list, activeClassId: lc.activeClassId });
  }
  if (action === 'delete') {
    const id = normClassId(body.id);
    if (meta.list.length <= 1) return json({ ok: false, error: '至少保留一个班级' }, 409);
    if (!meta.list.some(c => c.id === id)) return json({ ok: false, error: '班级不存在' }, 404);
    meta.list = meta.list.filter(c => c.id !== id);
    if (meta.activeClassId === id) meta.activeClassId = meta.list[0].id;
    await writeJSON(env, CLASSES_KEY, meta);
    await env.KV.delete(classStateKey(id));
    const lc = await listClasses(env);
    return json({ ok: true, classes: lc.list, activeClassId: lc.activeClassId });
  }
  if (action === 'activate') {
    const id = normClassId(body.id);
    if (!meta.list.some(c => c.id === id)) return json({ ok: false, error: '班级不存在' }, 404);
    meta.activeClassId = id;
    await writeJSON(env, CLASSES_KEY, meta);
    const lc = await listClasses(env);
    return json({ ok: true, classes: lc.list, activeClassId: lc.activeClassId });
  }
  return json({ ok: false, error: '未知班级操作' }, 400);
}

async function handleApi(request, env, url) {
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (request.method === 'GET' && (path === '/api/health' || path === '/health')) {
    const users = await getUsers(env);
    return json({ ok: true, service: 'class-score-master', hasAdmin: users.some(u => u.role === 'admin'), users: users.length, time: now() });
  }
  if (request.method === 'GET' && path === '/api/me') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return json({ ok: true, name: user.name, role: user.role, isAdmin: user.role === 'admin' });
  }
  if (request.method === 'POST' && path === '/api/register') return handleRegister(request, env);
  if (request.method === 'POST' && path === '/api/login') return handleLogin(request, env);
  if (request.method === 'POST' && path === '/api/logout') {
    const user = await requireAuth(request, env);
    if (user) await env.KV.delete('sess:' + user.token);
    return json({ ok: true });
  }
  if (request.method === 'GET' && (path === '/api/classes' || path === '/api/classes/')) {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return handleClasses(request, env, user);
  }
  if (request.method === 'POST' && path === '/api/classes') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return handleClasses(request, env, user);
  }
  if (request.method === 'GET' && path === '/api/state') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    const st = await getState(env, url.searchParams.get('classId') || undefined);
    if (zooTickAll(st.zoo, st.students, now(), Math.random, st.zooTopLimit)) await saveState(env, st);
    const users = await getUsers(env);
    return json(publicState(st, { me: { name: user.name, role: user.role, isAdmin: user.role === 'admin' }, hasAdmin: users.some(u => u.role === 'admin') }));
  }
  if (request.method === 'POST' && path === '/api/op') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    const run = () => handleOp(request, env, user);
    const p = opChain.then(run, run);
    opChain = p.then(() => {}, () => {});
    return p;
  }
  if (request.method === 'POST' && path === '/api/roster') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return handleRoster(request, env, user);
  }
  if (request.method === 'POST' && path === '/api/sync-upload') {
    const user = await requireAuth(request, env);
    if (!user) return json({ ok: false, error: '未登录' }, 401);
    return handleSyncUpload(request, env, user);
  }
  return json({ ok: false, error: '接口不存在' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() });
    try {
      if (url.pathname.startsWith('/api/') || url.pathname === '/health') {
        return await handleApi(request, env, url);
      }
      if (request.method === 'GET' && (url.pathname === '/' || url.pathname === '/m' || url.pathname === '/index.html')) {
        return new Response(MOBILE_HTML, {
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...corsHeaders() }
        });
      }
      if (request.method === 'GET' && url.pathname === '/manifest.webmanifest') {
        return new Response(JSON.stringify({
          name: '班级积分大师', short_name: '班级积分', start_url: '/', display: 'standalone',
          background_color: '#f7f3fd', theme_color: '#7C3AED', icons: []
        }), { headers: { 'Content-Type': 'application/manifest+json', ...corsHeaders() } });
      }
      return new Response('班级积分大师云端服务运行中', { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...corsHeaders() } });
    } catch (err) {
      return json({ ok: false, error: String(err && err.message || err) }, 500);
    }
  }
};
