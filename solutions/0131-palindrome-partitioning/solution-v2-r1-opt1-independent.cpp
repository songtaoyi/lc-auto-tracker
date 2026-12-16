class Solution {
public:
    vector<vector<string>> partition(string s) {
        int length = static_cast<int>(s.size());
        vector<vector<bool>> dp(length, vector<bool>(length, false));
        //dp[l][r] = (s[l] == s[r]) && (r - l <= 2 || dp[l + 1][r - 1])
        for (int i = 0; i < length; ++i) {
            dp[i][i] = true;
            int left = i;
            int right = i+1;
            while (left >= 0 && right < length) {
                if (s[left] == s[right])
                    dp[left][right] = true;
                else
                    break;
                ++right;
                --left;
            }
            left = i - 1;
            right = i + 1;
            while (left >= 0 && right < length) {
                if (s[left] == s[right])
                    dp[left][right] = true;
                else
                    break;
                ++right;
                --left;
            }
        }

        vector<vector<string>> ans;
        vector<string> path;
        dfs(0, ans, path, dp, s);
        return ans;
    }

private:
    void dfs(int index, vector<vector<string>>& ans, vector<string>& path,
             const vector<vector<bool>>& dp,const string& s) {
        if (index == dp.size()) {
            ans.push_back(path);
            return;
        }
        for (int i = index; i < dp.size(); ++i) {
            if (dp[index][i]) {
                path.push_back(s.substr(index, i - index + 1));
                dfs(i + 1, ans, path, dp, s);
                path.pop_back();
            }
        }
    }
};