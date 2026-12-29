class Solution {
public:
    bool isMatch(string s, string p) {
        vector<vector<int8_t>> memo(s.size() + 1, vector<int8_t>(p.size() + 1, -1));
        return dfs(s, p, 0, 0, memo);
    }

private:
    bool dfs(const string& s, const string& p, int sIndex, int pIndex,
             vector<vector<int8_t>>& memo) {
        if (memo[sIndex][pIndex] != -1) {
            return memo[sIndex][pIndex];
        }
        bool ans = false;

        if (pIndex >= p.size()) {
            // 1. p 走完了，看 s 是否也走完
            ans = (sIndex >= s.size());
        } else {
            bool firstMatch = (sIndex < s.size()) &&
                              (p[pIndex] == s[sIndex] || p[pIndex] == '.');
            if (pIndex + 1 < p.size() && p[pIndex + 1] == '*') {
                ans = dfs(s, p, sIndex, pIndex + 2, memo) ||
                      (firstMatch && dfs(s, p, sIndex + 1, pIndex, memo));
            } else {
                // 普通字符或单个 '.'，两边各走一步
                ans = firstMatch && dfs(s, p, sIndex + 1, pIndex + 1, memo);
            }
        }
        memo[sIndex][pIndex] = ans ? 1 : 0;
        return ans;
    }
};