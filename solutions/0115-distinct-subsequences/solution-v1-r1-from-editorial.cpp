class Solution {
public:
    int numDistinct(string s, string t) {
        int ans = 0;

        vector<vector<int>> memo(s.size(), vector<int>(t.size(), -1));
        return dfs(0, s, t, 0, memo);;
    }

private:
    int dfs(int sIndex, const string& s, const string& t, int tIndex,
            vector<vector<int>>& memo) {
        if (tIndex == t.size()) {
            return 1;
        }

        if (sIndex == s.size() || s.size() - sIndex < t.size() - tIndex)
            return 0;

        // ✅ 查表：如果算过，直接 O(1) 返回，不再重复递归
        if (memo[sIndex][tIndex] != -1) {
            return memo[sIndex][tIndex];
        }
        
        // 不选当前 s[sIndex]
        int ways = dfs(sIndex + 1, s, t, tIndex, memo);
        // 选当前 s[sIndex]（前提是字符匹配）
        if (s[sIndex] == t[tIndex]) {
            ways += dfs(sIndex + 1, s, t, tIndex + 1, memo);
        }
        return memo[sIndex][tIndex] = ways;
    }
};