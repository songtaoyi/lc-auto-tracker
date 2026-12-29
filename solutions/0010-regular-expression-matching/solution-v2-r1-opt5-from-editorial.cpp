class Solution {
public:
    bool isMatch(string s, string p) {
        if (s.empty() && p.empty())
            return true;
        vector<vector<int>> memo(s.size() + 1, vector<int>(p.size() + 1, -1));
        return dfs(s, p, 0, 0, memo);
    }

private:
    bool dfs(string& s, string& p, int sIndex, int pIndex,
             vector<vector<int>>& memo) {
        if (memo[sIndex][pIndex] != -1) {
            return memo[sIndex][pIndex];
        }
        bool ans = false;
        if ( sIndex >= s.size() && pIndex >= p.size()) {
            ans = true;
        } else if (pIndex >= p.size()) {
            ans = false;
        } else if (sIndex >= s.size() && p[pIndex] == '*')
            ans = dfs(s, p, sIndex, pIndex + 1, memo);
        else if (sIndex >= s.size() && p.size() >= pIndex &&
                 p[pIndex + 1] == '*') {
            ans = dfs(s, p, sIndex, pIndex + 2, memo);
        } else if (sIndex >= s.size() && p[pIndex] != '*') {
            ans = false;
        } else if (pIndex + 1 < p.size() && p[pIndex + 1] == '*') {
            bool firstMatch = (sIndex < s.size()) &&
                              (p[pIndex] == s[sIndex] || p[pIndex] == '.');
            ans = dfs(s, p, sIndex, pIndex + 2, memo) ||
                  (firstMatch && dfs(s, p, sIndex + 1, pIndex, memo));
        } else if (p[pIndex] == '.')
            ans = dfs(s, p, sIndex + 1, pIndex + 1, memo);
        else if (p[pIndex] != s[sIndex]) {
            ans = false;
        } else {
            ans = dfs(s, p, sIndex + 1, pIndex + 1, memo);
        }
        memo[sIndex][pIndex] = ans ? 1 : 0;
        return ans;
    }
};