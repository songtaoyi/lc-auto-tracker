class Solution {
public:
    vector<int> maxSlidingWindow(vector<int>& nums, int k) {
        int size = static_cast<int>(nums.size());
        vector<int> ans(size - k + 1);
        multiset<int> ms;

        for (int i = 0; i < k; ++i) {
            ms.insert(nums[i]);
        }
        ans[0] = *ms.rbegin();
        for (int i = k; i < size; ++i) {
            ms.insert(nums[i]);
            ms.erase(ms.find(nums[i - k]));
            ans[i - k + 1] = *ms.rbegin();
        }
        return ans;
    }
};