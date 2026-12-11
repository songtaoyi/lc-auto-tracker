// class Solution {
// public:
//     vector<int> dailyTemperatures(vector<int>& temperatures) {
//         int n = static_cast<int>(temperatures.size());
//         vector<int> ans(n, 0);
//         stack<int> s;
//         for (int i = n - 1; i >= 0; --i) {
//             while (!s.empty() && temperatures[s.top()] <= temperatures[i]) {
//                 s.pop();
//             }
//             if (!s.empty())
//                 ans[i] = s.top() - i;
//             s.emplace(i);
//         }
//         return ans;
//     }
// };

class Solution {
public:
    vector<int> dailyTemperatures(vector<int>& temperatures) {
        int n = static_cast<int>(temperatures.size());
        vector<int> ans(n, 0);
        vector<int> s;
        s.reserve(n);

        for (int i = n - 1; i >= 0; --i) {
            while (!s.empty() && temperatures[s.back()] <= temperatures[i]) {
                s.pop_back();
            }
            if (!s.empty()) {
                ans[i] = s.back() - i;
            }
            s.push_back(i);
        }
        return ans;
    }
};