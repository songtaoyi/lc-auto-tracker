// class Solution {
// public:
//     int findDuplicate(vector<int>& nums) {
//         int slow = 0;
//         int fast = 0;

//         // 1. 都从下标 0 出发，slow 走 1 步，fast 走 2 步
//         do {
//             slow = nums[slow];
//             fast = nums[nums[fast]];
//         } while (slow != fast);

//         // 2. 一个回到起点 0，两者每次各走 1 步，再次相遇即环入口（重复数）
//         slow = 0;
//         while (slow != fast) {
//             slow = nums[slow];
//             fast = nums[fast];
//         }

//         return slow;
//     }
// };

class Solution {
public:
    int findDuplicate(vector<int>& nums) {
        int n = static_cast<int>(nums.size()) - 1;
        int low = 1;
        int high = n;

        while (low < high) {
            int mid = low + (high - low) / 2;

            int count = 0;
            for (int num : nums) {
                if (num <= mid) {
                    ++count;
                }
            }

            if (count > mid) {
                // 重复数落在 [low, mid]
                high = mid;
            } else {
                // 重复数落在 [mid + 1, high]
                low = mid + 1;
            }
        }

        return low;
    }
};
