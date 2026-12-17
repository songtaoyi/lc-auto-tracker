class Solution {
public:
    vector<int> twoSum(vector<int>& numbers, int target) {
        if (numbers.empty())
            return {};
        auto right =
            upper_bound(numbers.begin(), numbers.end(), target - numbers[0]);
        if (right == numbers.end())
            --right;
        auto left = numbers.begin();
        while (left < right) {
            if ((*left + *right) == target)
                return {static_cast<int>(left - numbers.begin()) + 1,
                        static_cast<int>(right - numbers.begin()) + 1};
            if (*left + *right > target)
                right--;
            else
                left++;
        }
        return {};
    }
};