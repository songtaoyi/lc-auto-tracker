class Solution {
public:
    vector<vector<int>> subsetsWithDup(vector<int>& nums) {
        set<vector<int>> ansSet;
        vector<int> path;
        dfs(0, nums, path, ansSet);
        vector<vector<int>> ans;
        for (auto ele : ansSet) {
            ans.push_back(ele);
        }
        return ans;
    }

    void dfs(int id, vector<int>& nums, vector<int>& path, set<vector<int>>& ans) {
        if (id == nums.size()) {
            vector<int> path2(path);
            sort(path2.begin(), path2.end());
            ans.insert(path2);
            return;
        }

        path.push_back(nums[id]);
        dfs(id + 1, nums, path, ans);
        path.pop_back();
        dfs(id + 1, nums, path, ans);
    }
};