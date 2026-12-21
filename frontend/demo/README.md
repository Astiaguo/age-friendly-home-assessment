# Standalone sample home

From frontend, run `node demo/build.mjs` and `node demo/test.mjs` after the [project setup](../../README.md#run-locally). Open site/index.html. The build embeds five sample images from assets and generates the rule data locally.

The numbered photo notes in photos.ts are prepared in advance by visual review. A possible problem can be shown without assigning a cost. The household answers and quotes in model.ts are editable examples. They supply the functional information a still image cannot establish. The bathroom example includes an assumed need for support and water reaching the dry area. Neither is an observation of a person using the room.

The browser evaluates the selected activities against the shared rule catalogue. The compiler checks priority modifiers against the Python evaluator for 32 combinations of mobility, vision, falls and night waking. Living room checks share the bedroom and living activity family. The report filters by room while the allocator keeps one household budget. The decision export includes exact price breakpoints and excludes images.

## 独立演示

按[项目说明](../../README.md#中文说明)安装后，在 frontend 目录依次运行 `node demo/build.mjs` 和 `node demo/test.mjs`，打开 site/index.html。构建时嵌入五张示例图并生成规则数据。

photos.ts 记录预先整理的观察。model.ts 中的家庭回答和报价可修改。浴室需要支撑、洗澡时水流到干区均为模拟回答。疑似问题不会自动产生费用。

编译器将 32 种身体情况组合与 Python 规则逐项核对。客厅和卧室共享一组规则。报告按房间查看，预算按全屋分配。导出记录包含价格临界点，不附照片。
