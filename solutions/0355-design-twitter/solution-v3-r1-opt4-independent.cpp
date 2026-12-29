/*
LeetCode 355 设计推特（Design Twitter）复盘总结
1. 核心模型与架构演进
这道题本质上是多路有序流合并（K-way Merge） + 关系维护，从最初的调试一路演进到零拷贝拉取：
关系存储：unordered_map<int, unordered_set<int>> following
follow 直接插入（忽略自关注）；unfollow 先 find 再 erase，避免误插空桶。
推文存储与读取的三次演进：
单用户 priority_queue + 整堆拷贝：postTweet 截断到 LIMIT（10），但 getNewsFeed 必须拷贝原堆再 pop，既不能遍历又浪费常数。
vector<pair<long long, int>> + K 路归并（游标堆）：按时间递增追加，读时每人只进最新一条 {time, tweetId, uid, idx} 到大根堆，弹出后只推 idx - 1。零整堆拷贝，凑够 10 条提前终止。
有界历史（如 deque 截断到 LIMIT）：控制单用户空间上限，防止历史推文无限增长。
2. 复杂度与取舍
维度	K 路归并（Pull + 堆）	备注
postTweet	$O(1)$ 均摊	追加时间戳与 tweetId（建议 long long 防溢出）
getNewsFeed	$O((k + L) \log k)$	$k$ 为关注人数（含自己），$L = 10$；非空才入堆
空间	全量 $O(T)$ / 截断 $O(U \cdot L)$	刷题内存榜波动大，常数项受哈希表与节点分配影响
3. 本轮踩过的 C++ 坑清单
priority_queue 底层容器约束：不支持 operator[]；建堆/弹堆依赖随机访问迭代器，不能用 std::list（pop_heap 算 __last - __first 会直接报错）。
unordered_set::insert 返回值：返回 pair<iterator, bool>，不能直接赋回给 unordered_set。
遍历与查表纪律：priority_queue 没有迭代器，无法做只读范围 for；拿到 find 迭代器后直接用 it->second，避免二次 operator[] 查表和意外插空桶。
评测表现预期：数据规模不大时，K 路归并的渐近优势常被哈希查找、元组/结构体拷贝和评测噪声盖过；面试讲可扩展性（Pull + 热点 Push/缓存），刷题保正确性与低拷贝即可。

*/

class Twitter {
public:
    void postTweet(int userId, int tweetId) {
        auto& q = tweets[userId];
        if (static_cast<int>(q.size()) == LIMIT) {
            q.pop_front();
        }
        q.emplace_back(++timestamp, tweetId);
    }

    vector<int> getNewsFeed(int userId) {
        struct Node {
            long long time;
            int tweetId;
            int uid;
            int idx; // 0 .. size-1，越大约新
            bool operator<(const Node& o) const { return time < o.time; }
        };

        priority_queue<Node> pq;
        auto pushLatest = [&](int uid) {
            auto it = tweets.find(uid);
            if (it == tweets.end() || it->second.empty()) return;
            const auto& q = it->second;
            int last = static_cast<int>(q.size()) - 1;
            pq.push({q[last].first, q[last].second, uid, last});
        };

        pushLatest(userId);
        if (auto it = following.find(userId); it != following.end()) {
            for (int f : it->second) {
                if (f != userId) pushLatest(f);
            }
        }

        vector<int> ans;
        ans.reserve(LIMIT);
        while (!pq.empty() && static_cast<int>(ans.size()) < LIMIT) {
            Node cur = pq.top();
            pq.pop();
            ans.push_back(cur.tweetId);
            if (cur.idx > 0) {
                const auto& q = tweets[cur.uid];
                int prev = cur.idx - 1;
                pq.push({q[prev].first, q[prev].second, cur.uid, prev});
            }
        }
        return ans;
    }

    void follow(int followerId, int followeeId) {
        if (followerId != followeeId) following[followerId].insert(followeeId);
    }

    void unfollow(int followerId, int followeeId) {
        if (auto it = following.find(followerId); it != following.end()) {
            it->second.erase(followeeId);
        }
    }

private:
    static constexpr int LIMIT = 10;
    long long timestamp = 0;
    unordered_map<int, unordered_set<int>> following;
    unordered_map<int, deque<pair<long long, int>>> tweets;
};
