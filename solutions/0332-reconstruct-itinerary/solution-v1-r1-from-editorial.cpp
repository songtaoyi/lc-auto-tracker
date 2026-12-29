class Solution {
public:
    vector<string> findItinerary(vector<vector<string>>& tickets) {
        // 用小顶堆（min-heap）自动按字典序维护出边，省去排序和 bool used
        unordered_map<string, priority_queue<string, vector<string>, greater<string>>> mp;
        for (const auto& t : tickets) {
            mp[t[0]].push(t[1]);
        }

        vector<string> ans;
        dfs("JFK", mp, ans);
        reverse(ans.begin(), ans.end());
        return ans;
    }

private:
    void dfs(const string& curr,
             unordered_map<string, priority_queue<string, vector<string>, greater<string>>>& mp,
             vector<string>& ans) {
        auto& pq = mp[curr];
        while (!pq.empty()) {
            string next = pq.top();
            pq.pop(); // 走过就删掉，不需要回溯恢复
            dfs(next, mp, ans);
        }
        // 所有从 curr 出发的边都走完了，后序压入结果
        ans.push_back(curr);
    }
};
