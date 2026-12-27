class Solution {
public:
    vector<int> minInterval(vector<vector<int>>& intervals,
                            vector<int>& queries) {
        sort(intervals.begin(), intervals.end(),
             [](vector<int>& a, vector<int>& b) { return a[0] < b[0]; });
        vector<pair<int, int>> queriesWithIndex(queries.size());
        for (int i = 0; i < queries.size(); ++i) {
            queriesWithIndex[i] = pair<int, int>(queries[i], i);
        }
        sort(queriesWithIndex.begin(), queriesWithIndex.end());
        vector<int> ans(queries.size());
        priority_queue<pair<int,int>, vector<pair<int,int>>, greater<>> pq;
        auto it_intervals = intervals.begin();
        for (auto& queryWithIndex : queriesWithIndex) {
            while (it_intervals != intervals.end() &&
                   (*it_intervals)[0] <= queryWithIndex.first) {
                pq.emplace((*it_intervals)[1] - (*it_intervals)[0] + 1,
                            (*it_intervals)[1]);
                ++it_intervals;
            }
            while (!pq.empty() && pq.top().second < queryWithIndex.first) {
                pq.pop();
            }
            ans[queryWithIndex.second] = pq.empty() ? -1 : pq.top().first;
        }
        return ans;
    }
};