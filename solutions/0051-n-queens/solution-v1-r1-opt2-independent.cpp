class Solution {
public:
    vector<vector<string>> solveNQueens(int n) {
        vector<int> queenLocation;
        queenLocation.reserve(n);
        vector<vector<string>> ans;
        string str(n, '.');
        dfs(n, queenLocation, ans, str);
        return ans;
    }

private:
    void dfs(int n, vector<int>& queenLocation, vector<vector<string>>& ans,
             string& base) {
        int currentRow = queenLocation.size();
        if (queenLocation.size() == n) {
            ans.push_back({});
            for (int i = 0; i < n; ++i) {
                base[queenLocation[i]] = 'Q';
                ans.back().emplace_back(base);
                base[queenLocation[i]] = '.';
            }
            return;
        }
        for (int i = 0; i < n; ++i) {
            bool currentLocationValid = false;
            if (queenLocation.size() == 0) {
                currentLocationValid = true;
            }

            for (int j = 0; j < queenLocation.size(); ++j) {
                if (queenLocation[j] == i ||
                    abs(j - currentRow) == abs(queenLocation[j] - i))
                    break;
                if (j == queenLocation.size() - 1) {
                    currentLocationValid = true;
                }
            }
            if (currentLocationValid) {
                queenLocation.emplace_back(i);
                dfs(n, queenLocation, ans, base);
                queenLocation.pop_back();
            }
        }
    }
};