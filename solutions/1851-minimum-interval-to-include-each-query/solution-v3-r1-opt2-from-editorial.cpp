/*
LC 1851（包含每个查询的最小区间）—— 离线扫描线 + 最小堆

这道题的核心难点在于一个区间要同时满足三个条件：左端点 <= q、右端点 >= q、长度最小。如果在线逐个查询并反复二分排序，很容易在多个维度间顾此失彼且超时。

破局思路（分治三个维度）：

离线排序（消灭时间顺序）：题目不要求按输入顺序回答，因此把 queries 绑定原始下标后从小到大排序，intervals 按左端点升序排序。
双指针单调入堆（解决左端点）：从左往右遍历每个 q，把所有 left <= q 的区间统统塞进最小堆（存 {长度, 右端点}），每个区间最多入堆一次。
堆顶懒删除（解决右端点）：因为 q 单调递增，一旦发现堆顶区间的 right < q，说明它已经彻底过期，直接 pop() 扔掉。
取答案（解决长度最小）：清理完过期堆顶后，若堆非空，堆顶就是涵盖 q 的最短区间长度，填回 ans[原始下标]；堆空则填 -1。

口诀：离线排好序，左进右过期；最小堆顶留，过期才弹出。
*/

class Solution {
public:
    vector<int> minInterval(vector<vector<int>>& intervals,
                            vector<int>& queries) {
        sort(intervals.begin(), intervals.end(),
             [](const vector<int>& a, const vector<int>& b) { return a[0] < b[0]; });
        vector<pair<int, int>> queriesWithIndex;
        queriesWithIndex.reserve(queries.size());
        // reserve(queries.size());
        for (int i = 0; i < queries.size(); ++i) {
            queriesWithIndex.emplace_back(queries[i], i);
        }
        sort(queriesWithIndex.begin(), queriesWithIndex.end());
        vector<int> ans(queries.size());
        priority_queue<pair<int,int>, vector<pair<int,int>>, greater<>> pq;
        auto it_intervals = intervals.begin();
        for (const auto& [q, idx] : queriesWithIndex) {
            while (it_intervals != intervals.end() &&
                   (*it_intervals)[0] <= q) {
                pq.emplace((*it_intervals)[1] - (*it_intervals)[0] + 1,
                            (*it_intervals)[1]);
                ++it_intervals;
            }
            while (!pq.empty() && pq.top().second < q) {
                pq.pop();
            }
            ans[idx] = pq.empty() ? -1 : pq.top().first;
        }
        return ans;
    }
};