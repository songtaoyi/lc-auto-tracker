class Solution {
public:
    vector<int> minInterval(vector<vector<int>>& intervals,
                            vector<int>& queries) {
        sort(intervals.begin(), intervals.end(),
             [](vector<int>& a, vector<int>& b) { return a[0] < b[0]; });
        vector<vector<int>> queriesWithIndex(queries.size());
        for (int i = 0; i < queries.size(); ++i) {
            queriesWithIndex[i] = {queries[i], i};
        }
        sort(queriesWithIndex.begin(), queriesWithIndex.end());
        vector<int> ans(queries.size());
        priority_queue<vector<int>, vector<vector<int>>, greater<>> pq;
        auto it_intervals = intervals.begin();
        for (auto& queryWithIndex : queriesWithIndex) {
            while (it_intervals != intervals.end() &&
                   (*it_intervals)[0] <= queryWithIndex[0]) {
                pq.push({(*it_intervals)[1] - (*it_intervals)[0] + 1,
                         (*it_intervals)[1]});
                ++it_intervals;
            }
            while (!pq.empty() && pq.top()[1] < queryWithIndex[0]) {
                pq.pop();
            }
            ans[queryWithIndex[1]] = pq.empty() ? -1 : pq.top()[0];
        }
        return ans;
    }
};