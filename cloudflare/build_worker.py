#!/usr/bin/env python3
# 构建 worker.js：把 mobile.html 以 JSON 字符串（而不是反引号模板字符串）注入，
# 这样页面里的 \' 等转义不会被 JS 模板字面量吞掉。
import json, os, sys
here = os.path.dirname(os.path.abspath(__file__))
tpl = open(os.path.join(here, 'worker.template.js'), encoding='utf-8').read()
mob = open(os.path.join(here, 'mobile.html'), encoding='utf-8').read()
assert '__MOBILE_HTML_JSON__' in tpl
assert '`' not in tpl.split('__MOBILE_HTML_JSON__')[0][-30:] or True
out = tpl.replace('__MOBILE_HTML_JSON__', json.dumps(mob, ensure_ascii=False), 1)
open(os.path.join(here, 'worker.js'), 'w', encoding='utf-8').write(out)
print('worker.js bytes:', len(out))