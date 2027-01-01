<!-- ai-review-meta: source-sha256:d1d3e873880b4561 -->
你好！我是你的算法面试官。针对你提交的 SQL 题解（LeetCode 1174. 即时食物配送 II），我从专业评审的角度为你提供以下精炼分析：

### 1. 时间复杂度
* **Big-O**：$O(N \log N)$ （$N$ 为 `Delivery` 表的行数）
* **一句话推导**：窗口函数 `ROW_NUMBER() OVER (PARTITION BY customer_id ORDER BY order_date)` 需要对每个客户的订单进行排序，主导了整体的时间开销。

### 2. 空间复杂度
* **Big-O**：$O(N)$ 额外辅助空间
* **一句话推导**：CTE（公共表达式）`FirstOrder` 需要存储中间结果集，其规模与原表量级相当（或取决于分组后的数据量）。

### 3. 最优性判断
* **是否达理论最优**：**未达到极致最优**。
* **更优解思路**：使用 `GROUP BY customer_id` 配合聚合函数 `MIN(order_date)` 找出每个用户的首单日期，再与原表做半连接（Semi-Join）或内连接。这样可以避免 `ROW_NUMBER()` 的显式排序开销，在多数数据库中基于 Hash Join/Index 的优化表现会优于全表排序。

### 4. 工程与常数项体检
* **正确性与鲁棒性**：
  * 使用 `ROW_NUMBER()` 能够正确处理同一天有多个首单的极端情况（虽然通常业务上首单唯一，但用 `ROW_NUMBER` 比 `RANK` 更安全，能防止多行导致计算膨胀）。
  * 分母计算使用了 `100.0 * AVG(...)`，有效避免了整数相除的截断误差。
* **潜在风险**：如果 `customer_id` 没有索引，`PARTITION BY` 会触发昂贵的磁盘排序（Spill to disk）。工程上应确保存储引擎在 `(customer_id, order_date)` 上建立了复合索引。

### 5. 30秒面试口述话术
> “这道题的核心思路是‘先过滤出每个用户的首单，再计算即时订单占比’。我使用了 CTE 配合 `ROW_NUMBER()` 窗口函数按 `customer_id` 和 `order_date` 升序标记首单，外层通过 `WHERE rn = 1` 筛选，并利用 `CASE WHEN` 结合 `AVG` 算术转换求出百分比。时间复杂度是 $O(N \log N)$ 瓶颈在于排序，空间复杂度是 $O(N)$ 用于存储中间 CTE 结果。如果追求常数项优化，也可以用 `GROUP BY` 加 `MIN(order_date)` 的方式来替代窗口函数。”
