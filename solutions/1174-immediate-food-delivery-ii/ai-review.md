<!-- ai-review-meta: source-sha256:a41873e32a2c8d01 -->
你好！我是你的算法面试官。针对你提交的 SQL 版本的 LeetCode 1174 题解，以下是我的专业评估与精炼分析：

---

### 1. 时间复杂度
* **复杂度**：$O(N \log N)$ 或 $O(N)$（取决于底层数据库引擎对 `GROUP BY` 的实现）
* **一句话推导**：全表扫描 `Delivery` 表一次并进行分组聚合（`GROUP BY customer_id`），数据量 $N$ 决定了排序或哈希聚合的开销，外层计算均值和百分比为 $O(K)$（$K$ 为客户数）。

### 2. 空间复杂度
* **额外辅助空间**：$O(K)$（$K$ 为独立客户数）
* **输出空间**：$O(1)$
* **说明**：CTE（公共表达式）`FirstOrder` 在内存或临时表中需要存储每个客户的第一单聚合数据，额外空间消耗与唯一客户数 $K$ 成正比。

### 3. 最优性判断
* **是否已达理论最优**：**未完全达到最优**。
* **更优解思路**：
  当前解法使用了 `MIN(order_date)` 和 `HAVING order_date = MIN(order_date)`，在某些 SQL 方言中会导致对同一张表或分组进行多轮扫描。更标准、性能更好的理论最优解法是利用窗口函数（如 `ROW_NUMBER()` 或 `RANK()`）配合子查询/CTE 来标记首单：
  ```sql
  WITH RankedDelivery AS (
      SELECT 
          customer_id,
          order_date,
          customer_pref_delivery_date,
          ROW_NUMBER() OVER(PARTITION BY customer_id ORDER BY order_date ASC) as rn
      FROM Delivery
  )
  SELECT 
      ROUND(100.0 * SUM(CASE WHEN order_date = customer_pref_delivery_date THEN 1 ELSE 0 END) / COUNT(*), 2) AS immediate_percentage
  FROM RankedDelivery
  WHERE rn = 1;
  ```
  这样可以精准定位首单，避免聚合函数的逻辑歧义。

### 4. 工程与常数项体检
* **聚合逻辑潜在风险**：在 `FirstOrder` 中同时对 `order_date` 和 `customer_pref_delivery_date` 取 `MIN` 存在业务逻辑隐患。如果某个客户在同一天有多单，且首单的 `order_date` 相同但 `customer_pref_delivery_date` 不同，独立取 `MIN` 可能会把不同订单的字段拼凑在一起，导致产生“幽灵订单”。
* **数值精度**：使用了 `ROUND(..., 2)` 并乘以 `100.0` 转换为浮点数，符合题目要求的保留两位小数输出。
* **边界处理**：`AVG()` 会自动忽略 `NULL`，配合 `CASE WHEN` 转为 1/0 处理百分比较为安全。

### 5. 30秒面试口述话术
> “这道题的核心在于**先锁定每个用户的‘首次订单’**，再计算即时订单的占比。我的代码通过 CTE 按照 `customer_id` 分组并利用 `MIN(order_date)` 筛选出首单，外层通过条件判断和 `AVG` 计算百分比。时间复杂度主要取决于分组聚合的开销，为 $O(N)$ 到 $O(N \log N)$ 级别。不过在工程上，用 `ROW_NUMBER()` 窗口函数来替代 `GROUP BY` 配合 `MIN` 会更严谨，能有效避免同一天多单时的字段错位问题。”
